from __future__ import annotations

import asyncio
import html
import logging
import smtplib
import ssl
from email.message import EmailMessage
from typing import Optional

import httpx

from ..config import Settings

logger = logging.getLogger(__name__)


def _wrap_html(title: str, body_html: str, cta_label: str = "", cta_url: str = "") -> str:
    safe_title = html.escape(title)
    cta_block = ""
    if cta_label and cta_url:
        safe_url = html.escape(cta_url, quote=True)
        safe_label = html.escape(cta_label)
        cta_block = (
            f'<p style="margin:24px 0 8px;">'
            f'<a href="{safe_url}" style="display:inline-block;background:#E85D44;color:#FFFFFF;'
            f'text-decoration:none;font-weight:700;padding:12px 22px;border-radius:12px;">'
            f"{safe_label}</a></p>"
        )
    return f"""<!DOCTYPE html>
<html>
  <body style="margin:0;padding:24px;background:#FAF5EE;font-family:'Segoe UI',Arial,sans-serif;color:#162642;">
    <div style="max-width:540px;margin:0 auto;background:#FFFDF9;border:1px solid #EADFCC;border-radius:18px;padding:28px;">
      <div style="font-size:13px;font-weight:700;color:#E85D44;letter-spacing:0.04em;text-transform:uppercase;">
        Famili
      </div>
      <h1 style="margin:8px 0 14px;font-size:22px;line-height:1.3;color:#162642;">{safe_title}</h1>
      <div style="font-size:15px;line-height:1.6;color:#2C3E5E;">
        {body_html}
      </div>
      {cta_block}
      <hr style="border:none;border-top:1px solid #EADFCC;margin:24px 0 12px;" />
      <p style="margin:0;font-size:12px;color:#64748B;">
        Sent via Famili — Warm, multilingual family connection.
      </p>
    </div>
  </body>
</html>"""


def _send_webhook_sync(
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
    settings: Settings,
) -> dict:
    webhook_url = settings.email_webhook_url.strip()
    from_name = (settings.smtp_from_name or "Famili").strip()
    payload = {
        "to": to_email,
        "subject": subject,
        "html": html_body,
        "text": text_body,
        "from_name": from_name,
    }
    if settings.email_webhook_secret.strip():
        payload["secret"] = settings.email_webhook_secret.strip()

    try:
        # Google Apps Script web apps return a 302 redirect after executing doPost
        with httpx.Client(timeout=15.0, follow_redirects=True) as client:
            resp = client.post(webhook_url, json=payload)
            resp.raise_for_status()
            try:
                body = resp.json()
                if isinstance(body, dict) and body.get("ok") is False:
                    raise RuntimeError(str(body.get("error") or "Webhook returned ok=false"))
            except ValueError:
                pass
        return {
            "sent": True,
            "mode": "live",
            "recipient": to_email,
            "note": "Email sent via HTTPS email webhook.",
        }
    except Exception as exc:
        logger.warning("Webhook email send to %s failed: %s", to_email, exc)
        return {
            "sent": False,
            "mode": "error",
            "recipient": to_email,
            "note": f"Webhook email failed ({type(exc).__name__}): {exc}",
        }


def _send_smtp_sync(
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
    settings: Settings,
) -> dict:
    if settings.has_webhook_config:
        return _send_webhook_sync(to_email, subject, html_body, text_body, settings)

    if not settings.has_smtp_config:
        return {
            "sent": False,
            "mode": "unconfigured",
            "recipient": to_email,
            "note": "Email delivery is not configured (set EMAIL_WEBHOOK_URL or SMTP_USER + SMTP_PASSWORD).",
        }

    from_email = (settings.smtp_from_email or settings.smtp_user).strip()
    from_name = (settings.smtp_from_name or "Famili").strip()

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"{from_name} <{from_email}>"
    msg["To"] = to_email
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")

    context = ssl.create_default_context()
    try:
        if int(settings.smtp_port) == 465:
            with smtplib.SMTP_SSL(
                settings.smtp_host.strip(), int(settings.smtp_port), context=context, timeout=15
            ) as server:
                server.login(settings.smtp_user.strip(), settings.smtp_password.strip())
                server.send_message(msg)
        else:
            with smtplib.SMTP(
                settings.smtp_host.strip(), int(settings.smtp_port), timeout=15
            ) as server:
                server.ehlo()
                server.starttls(context=context)
                server.ehlo()
                server.login(settings.smtp_user.strip(), settings.smtp_password.strip())
                server.send_message(msg)

        return {
            "sent": True,
            "mode": "live",
            "recipient": to_email,
            "note": f"Email sent from {from_email} via {settings.smtp_host}.",
        }
    except Exception as exc:
        logger.warning("SMTP send to %s failed: %s", to_email, exc)
        return {
            "sent": False,
            "mode": "error",
            "recipient": to_email,
            "note": f"Email failed ({type(exc).__name__}): {exc}",
        }


async def send_email_async(
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
    settings: Settings,
) -> dict:
    if not to_email or "@" not in to_email:
        return {
            "sent": False,
            "mode": "skipped",
            "recipient": to_email or "",
            "note": "No valid recipient email address.",
        }
    return await asyncio.to_thread(
        _send_smtp_sync, to_email.strip(), subject, html_body, text_body, settings
    )


def fire_and_forget_email(
    to_email: Optional[str],
    subject: str,
    html_body: str,
    text_body: str,
    settings: Settings,
) -> None:
    """Schedule a non-blocking email task when an event loop is running and email is configured."""
    if not to_email or not settings.has_email_config:
        return
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(send_email_async(to_email, subject, html_body, text_body, settings))
    except RuntimeError:
        # Called inside a sync route threadpool; run cleanly without blocking response
        import threading

        threading.Thread(
            target=_send_smtp_sync,
            args=(to_email.strip(), subject, html_body, text_body, settings),
            daemon=True,
        ).start()


def send_welcome_email(to_email: str, name: str, settings: Settings) -> None:
    safe_name = html.escape(name)
    url = settings.effective_app_url
    html_body = _wrap_html(
        f"Welcome to Famili, {name}!",
        f"<p>Namaste <strong>{safe_name}</strong>,</p>"
        f"<p>Your Famili account is ready. Add your loved ones, call across Indian languages with live Sarvam translation, and save shared memories together.</p>",
        cta_label="Open Famili",
        cta_url=url,
    )
    text_body = (
        f"Namaste {name},\n\n"
        f"Welcome to Famili! Your account is ready.\n"
        f"Open Famili: {url}\n"
    )
    fire_and_forget_email(
        to_email, "Welcome to Famili", html_body, text_body, settings
    )


def send_incoming_call_email(
    to_email: str,
    callee_name: str,
    caller_name: str,
    caller_language: str,
    call_id: str,
    settings: Settings,
) -> None:
    url = f"{settings.effective_app_url.rstrip('/')}/call/live/{call_id}"
    html_body = _wrap_html(
        f"{caller_name} is calling you on Famili",
        f"<p>Hi <strong>{html.escape(callee_name)}</strong>,</p>"
        f"<p><strong>{html.escape(caller_name)}</strong> ({html.escape(caller_language)}) just started a voice call with you on Famili.</p>",
        cta_label="Join Call",
        cta_url=url,
    )
    text_body = (
        f"Hi {callee_name},\n\n"
        f"{caller_name} is calling you on Famili.\n"
        f"Open Famili to answer: {url}\n"
    )
    fire_and_forget_email(
        to_email,
        f"Incoming Famili call from {caller_name}",
        html_body,
        text_body,
        settings,
    )


def send_postcard_email(
    to_email: str,
    recipient_name: str,
    sender_name: str,
    original_text: str,
    translated_text: str,
    settings: Settings,
) -> None:
    url = settings.effective_app_url
    html_body = _wrap_html(
        f"A warm voice postcard from {sender_name}",
        f"<p>Hi <strong>{html.escape(recipient_name)}</strong>,</p>"
        f"<p><strong>{html.escape(sender_name)}</strong> sent you a quick note while busy:</p>"
        f'<blockquote style="margin:14px 0;padding:14px 16px;background:#FAF5EE;border-left:4px solid #E85D44;border-radius:8px;font-size:16px;">'
        f"{html.escape(translated_text)}</blockquote>"
        f'<p style="font-size:13px;color:#64748B;">Original: {html.escape(original_text)}</p>',
        cta_label="Listen on Famili",
        cta_url=url,
    )
    text_body = (
        f"Hi {recipient_name},\n\n"
        f"{sender_name} sent you a voice postcard on Famili:\n"
        f"\"{translated_text}\"\n"
        f"(Original: {original_text})\n\n"
        f"Open Famili: {url}\n"
    )
    fire_and_forget_email(
        to_email,
        f"Voice postcard from {sender_name}",
        html_body,
        text_body,
        settings,
    )


def send_shared_memory_email(
    to_email: str,
    recipient_name: str,
    sender_name: str,
    memory_title: str,
    summary_or_notes: str,
    settings: Settings,
) -> None:
    url = f"{settings.effective_app_url.rstrip('/')}/memories"
    html_body = _wrap_html(
        f"New shared family memory: {memory_title}",
        f"<p>Hi <strong>{html.escape(recipient_name)}</strong>,</p>"
        f"<p><strong>{html.escape(sender_name)}</strong> saved a mutually consented memory in your shared Famili vault:</p>"
        f'<p style="padding:14px;background:#FAF5EE;border-radius:10px;border:1px solid #EADFCC;">'
        f"<strong>{html.escape(memory_title)}</strong><br/>{html.escape(summary_or_notes[:300])}</p>",
        cta_label="Open Memory Journal",
        cta_url=url,
    )
    text_body = (
        f"Hi {recipient_name},\n\n"
        f"{sender_name} saved a shared memory: {memory_title}\n"
        f"{summary_or_notes[:300]}\n\n"
        f"View Memory Journal: {url}\n"
    )
    fire_and_forget_email(
        to_email,
        f"Shared family memory: {memory_title}",
        html_body,
        text_body,
        settings,
    )


async def send_reminder_email(
    to_email: str,
    recipient_name: str,
    member_name: str,
    reminder_title: str,
    friendly_message: str,
    scheduled_for: str,
    settings: Settings,
) -> dict:
    url = f"{settings.effective_app_url.rstrip('/')}/reminders"
    html_body = _wrap_html(
        f"Call reminder: {member_name}",
        f"<p>Hi <strong>{html.escape(recipient_name)}</strong>,</p>"
        f"<p><strong>{html.escape(reminder_title)}</strong></p>"
        f"<p>{html.escape(friendly_message)}</p>"
        f'<p style="font-size:13px;color:#64748B;">Scheduled for: {html.escape(scheduled_for)}</p>',
        cta_label="Open Famili Reminders",
        cta_url=url,
    )
    text_body = (
        f"Hi {recipient_name},\n\n"
        f"Reminder: {reminder_title} ({member_name})\n"
        f"{friendly_message}\n"
        f"Scheduled for: {scheduled_for}\n\n"
        f"Open Famili: {url}\n"
    )
    return await send_email_async(
        to_email, f"Famili reminder: {reminder_title}", html_body, text_body, settings
    )


async def send_checkin_digest_email(
    to_email: str,
    user_name: str,
    due_members: list[dict],
    settings: Settings,
) -> dict:
    if not due_members:
        return {
            "sent": False,
            "mode": "skipped",
            "recipient": to_email,
            "note": "All family members are within their check-in goal.",
        }

    base_url = settings.effective_app_url.rstrip("/")
    rows_html = "".join(
        f'<li style="margin-bottom:10px;padding:10px 12px;background:#FAF5EE;border-radius:10px;border:1px solid #EADFCC;">'
        f"<strong>{html.escape(m['name'])}</strong> ({html.escape(m['relationship'])}) — "
        f"<span style=\"color:#C93B22;font-weight:700;\">{m['days_since_contact']} days</span> since last contact "
        f"(goal: every {m['check_in_frequency_days']}d) "
        f'&nbsp;<a href="{html.escape(base_url + "/call/" + m["member_id"], quote=True)}" '
        f'style="color:#E85D44;font-weight:700;text-decoration:none;">Call →</a>'
        f"</li>"
        for m in due_members
    )
    list_text = "\n".join(
        f"- {m['name']} ({m['relationship']}): {m['days_since_contact']} days since last contact (goal: every {m['check_in_frequency_days']}d)"
        for m in due_members
    )

    count = len(due_members)
    subject = (
        f"Famili check-in: It's been {due_members[0]['days_since_contact']} days since you spoke with {due_members[0]['name']}"
        if count == 1
        else f"Famili check-in: {count} family members are waiting to hear from you"
    )
    html_body = _wrap_html(
        "Time for a warm family check-in",
        f"<p>Hi <strong>{html.escape(user_name)}</strong>,</p>"
        f"<p>It has been a few days since you last connected with:</p>"
        f'<ul style="list-style:none;padding:0;margin:14px 0;">{rows_html}</ul>',
        cta_label="Open Famili Dashboard",
        cta_url=base_url,
    )
    text_body = (
        f"Hi {user_name},\n\n"
        f"It has been a few days since you last connected with:\n"
        f"{list_text}\n\n"
        f"Open Famili: {base_url}\n"
    )
    return await send_email_async(to_email, subject, html_body, text_body, settings)


async def send_test_email(to_email: str, user_name: str, settings: Settings) -> dict:
    via_label = "HTTPS email webhook" if settings.has_webhook_config else settings.smtp_host
    html_body = _wrap_html(
        "Your Famili email setup works!",
        f"<p>Hi <strong>{html.escape(user_name)}</strong>,</p>"
        f"<p>This test email confirms your email delivery (<code>{html.escape(via_label)}</code>) is working cleanly.</p>",
        cta_label="Open Famili",
        cta_url=settings.effective_app_url,
    )
    text_body = (
        f"Hi {user_name},\n\n"
        f"This test email confirms your Famili email delivery ({via_label}) is working!\n"
    )
    return await send_email_async(
        to_email, "Famili — Test Email Confirmed", html_body, text_body, settings
    )
