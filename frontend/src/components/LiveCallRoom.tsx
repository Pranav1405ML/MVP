"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookmarkPlus,
  Check,
  CheckCircle2,
  FileText,
  Heart,
  MessageSquareHeart,
  Mic,
  MicOff,
  Paperclip,
  PhoneOff,
  Radio,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { api, getWsBase, resolveMediaUrl } from "@/lib/api";
import { LANGUAGES, getLanguageMeta } from "@/lib/languages";
import {
  ContinuousAudioPlayer,
  RealtimeVoiceCapturer,
} from "@/lib/realtimeVoice";
import {
  playBase64AudioOrBrowser,
  speakWithBrowser,
  stopAllSpeechPlayback,
} from "@/lib/speech";
import {
  CallSession,
  CallTurnEvent,
  ConversationStarter,
  FamilyMember,
  LanguageCode,
  ListenMode,
  MemoryEntry,
  MemoryMediaItem,
  MemoryType,
} from "@/lib/types";
import { useApp } from "./AppContext";
import { ModeBadge } from "./ModeBadge";
import { AudioWaveform } from "./FamiliIllustrations";
import { FamilyAvatar } from "./FamilyAvatar";

export function LiveCallRoom({ callId }: { callId: string }) {
  const { user, systemStatus } = useApp();
  const senior = Boolean(user?.senior_mode);

  const [session, setSession] = useState<CallSession | null>(null);
  const [turns, setTurns] = useState<CallTurnEvent[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [seconds, setSeconds] = useState(0);
  const [draftText, setDraftText] = useState("");
  const [pendingAttachments, setPendingAttachments] = useState<MemoryMediaItem[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [sending, setSending] = useState(false);
  const [muted, setMuted] = useState(false);
  const [listenMode, setListenMode] = useState<"translated" | "original">("translated");
  const [micStatus, setMicStatus] = useState<
    "connecting" | "listening" | "muted" | "blocked" | "unsupported"
  >("connecting");
  const [micRetryNonce, setMicRetryNonce] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [translatingVoice, setTranslatingVoice] = useState(false);
  const [rtcStatus, setRtcStatus] = useState<
    "idle" | "waiting" | "connecting" | "connected" | "failed"
  >("idle");
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [partnerVoiceState, setPartnerVoiceState] = useState<{
    muted?: boolean;
    listenMode?: "translated" | "original";
    speaking?: boolean;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [starters, setStarters] = useState<ConversationStarter[]>([]);
  const [lastMemory, setLastMemory] = useState<MemoryEntry | null>(null);
  const [calleeMatchedMemberId, setCalleeMatchedMemberId] = useState<string | null>(null);
  const [assistantFocus, setAssistantFocus] = useState<
    "starter" | "silence_breaker" | "gentle_checkin"
  >("starter");

  const [showConsentModal, setShowConsentModal] = useState(false);
  const [memoryType, setMemoryType] = useState<MemoryType>("story");
  const [selectedMemoryMedia, setSelectedMemoryMedia] = useState<MemoryMediaItem[]>([]);
  const [callerConsent, setCallerConsent] = useState(false);
  const [calleeConsent, setCalleeConsent] = useState(false);
  const [generateSummary, setGenerateSummary] = useState(true);
  const [memoryTitle, setMemoryTitle] = useState("");
  const [memoryNotes, setMemoryNotes] = useState("");
  const [memoryMood, setMemoryMood] = useState("warm");
  const [savingMemory, setSavingMemory] = useState(false);
  const [memorySaved, setMemorySaved] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);

  const lastSeqRef = useRef(0);
  const allTurnsRef = useRef<CallTurnEvent[]>([]);
  const shownConsentRef = useRef(false);

  const mutedRef = useRef(false);
  const listenModeRef = useRef<ListenMode>("translated");
  const partnerListenModeRef = useRef<ListenMode>("translated");
  const speakingRef = useRef(false);
  const rtcStatusRef = useRef<"idle" | "waiting" | "connecting" | "connected" | "failed">("idle");
  const myLangRef = useRef<LanguageCode>("en-IN");
  const partnerLangRef = useRef<LanguageCode>("hi-IN");
  const sessionRef = useRef<CallSession | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const capturerRef = useRef<RealtimeVoiceCapturer | null>(null);
  const rawPlayerRef = useRef<ContinuousAudioPlayer | null>(null);
  const lastAudioSeqRef = useRef(0);
  const rawUploadInFlightRef = useRef(false);
  const meterBarRef = useRef<HTMLDivElement | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);

  const utteranceQueueRef = useRef<Blob[]>([]);
  const sttWorkerActiveRef = useRef(false);
  const ttsQueueRef = useRef<CallTurnEvent[]>([]);
  const ttsWorkerActiveRef = useRef(false);
  const syncNowRef = useRef<(() => Promise<void>) | null>(null);
  const enqueueUtteranceRef = useRef<(wavBlob: Blob) => void>(() => {});
  const seenTurnSeqsRef = useRef<Set<number>>(new Set());
  const syncInFlightRef = useRef(false);
  const syncQueuedRef = useRef(false);
  const lastSentTranscriptRef = useRef<{ text: string; at: number } | null>(null);

  const isCaller = Boolean(user && session && session.caller_user_id === user.id);
  const partnerName = session
    ? isCaller
      ? session.callee_name
      : session.caller_name
    : "";
  const myLang: LanguageCode = session
    ? isCaller
      ? session.caller_language
      : session.callee_language
    : user?.preferred_language ?? "en-IN";
  const partnerLang: LanguageCode = session
    ? isCaller
      ? session.callee_language
      : session.caller_language
    : "hi-IN";

  const sendWsPayload = (payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const drainTtsQueue = async () => {
    if (ttsWorkerActiveRef.current) return;
    ttsWorkerActiveRef.current = true;
    try {
      while (ttsQueueRef.current.length > 0) {
        if (listenModeRef.current !== "translated") {
          ttsQueueRef.current = [];
          break;
        }
        const turn = ttsQueueRef.current.shift();
        if (!turn) continue;
        capturerRef.current?.setPaused(true);
        await playBase64AudioOrBrowser({
          audioBase64: turn.audio_base64,
          mimeType: turn.audio_mime_type,
          text: turn.translated_text,
          language: turn.target_language,
          useBrowserFallback: turn.use_browser_speech_fallback,
          waitForEnd: true,
        });
      }
    } finally {
      // Short guard delay so speaker tail does not re-trigger VAD
      await new Promise((r) => setTimeout(r, 220));
      capturerRef.current?.setPaused(false);
      ttsWorkerActiveRef.current = false;
    }
  };

  const enqueueUtterance = (wavBlob: Blob) => {
    if (partnerListenModeRef.current !== "translated") return;
    if (utteranceQueueRef.current.length >= 5) {
      utteranceQueueRef.current.shift();
    }
    utteranceQueueRef.current.push(wavBlob);

    const drainStt = async () => {
      if (sttWorkerActiveRef.current) return;
      sttWorkerActiveRef.current = true;
      setTranslatingVoice(true);
      try {
        while (utteranceQueueRef.current.length > 0) {
          const currentSession = sessionRef.current;
          if (
            !currentSession ||
            currentSession.status !== "accepted" ||
            partnerListenModeRef.current !== "translated"
          ) {
            utteranceQueueRef.current = [];
            break;
          }
          const blob = utteranceQueueRef.current.shift();
          if (!blob) continue;
          try {
            const stt = await api.speechToText(blob, myLangRef.current);
            if (partnerListenModeRef.current !== "translated") {
              utteranceQueueRef.current = [];
              break;
            }
            const cleaned = (stt.transcript || "").trim();
            const normalized = cleaned
              .toLowerCase()
              .replace(/[.,!?;:'"()\-–—\s]+/g, " ")
              .trim();
            if (!normalized) continue;
            const prevSent = lastSentTranscriptRef.current;
            if (
              prevSent &&
              prevSent.text === normalized &&
              Date.now() - prevSent.at < 9000
            ) {
              continue;
            }
            lastSentTranscriptRef.current = { text: normalized, at: Date.now() };
            const sentTurn = await api.sendCallTurn(currentSession.id, {
              text: cleaned,
              attachments: [],
              source_language: myLangRef.current,
              target_language: partnerLangRef.current,
            });
            // Guard against distant speaker TTS echoing back into our mic
            const guardMs = Math.min(
              5500,
              Math.max(2500, (sentTurn.translated_text?.length || 20) * 85 + 1200)
            );
            capturerRef.current?.setEchoGuard(guardMs);
            sendWsPayload({ type: "turn-added" });
            await syncNowRef.current?.();
          } catch (err) {
            setActionError(
              err instanceof Error ? err.message : "Voice transcription failed."
            );
          }
        }
      } finally {
        sttWorkerActiveRef.current = false;
        setTranslatingVoice(false);
      }
    };

    void drainStt();
  };

  const partnerListenMode: ListenMode =
    partnerVoiceState?.listenMode ??
    (session
      ? isCaller
        ? session.callee_listen_mode
        : session.caller_listen_mode
      : "translated");

  useEffect(() => {
    myLangRef.current = myLang;
    partnerLangRef.current = partnerLang;
    sessionRef.current = session;
    partnerListenModeRef.current = partnerListenMode;
    enqueueUtteranceRef.current = enqueueUtterance;
  });

  useEffect(() => {
    const isAccepted = session?.status === "accepted";
    const shouldTranslate = isAccepted && partnerListenMode === "translated";
    const shouldRelayRaw =
      isAccepted && partnerListenMode === "original" && rtcStatus !== "connected";
    capturerRef.current?.setVadEnabled(shouldTranslate);
    capturerRef.current?.setRawStreaming(shouldRelayRaw);
    if (!shouldTranslate) {
      utteranceQueueRef.current = [];
    }
  }, [session?.status, partnerListenMode, rtcStatus]);

  const memoryTargetMemberId = isCaller
    ? session?.member_id || null
    : calleeMatchedMemberId;

  const allCallAttachments = useMemo(() => {
    const seen = new Set<string>();
    const list: MemoryMediaItem[] = [];
    for (const t of turns) {
      for (const att of t.attachments || []) {
        if (!seen.has(att.id)) {
          seen.add(att.id);
          list.push(att);
        }
      }
    }
    return list;
  }, [turns]);

  // Poll call state + incoming translated turns & attachments (also triggered instantly via WS)
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    const sync = async () => {
      if (syncInFlightRef.current) {
        syncQueuedRef.current = true;
        return;
      }
      syncInFlightRef.current = true;
      try {
        const res = await api.syncCall(callId, lastSeqRef.current);
        if (cancelled) return;
        setSession(res.session);
        setLoadError(null);

        if (res.turns.length > 0) {
          const freshTurns = res.turns.filter(
            (t) => !seenTurnSeqsRef.current.has(t.seq)
          );
          for (const t of res.turns) {
            seenTurnSeqsRef.current.add(t.seq);
            if (t.seq > lastSeqRef.current) {
              lastSeqRef.current = t.seq;
            }
          }
          if (freshTurns.length > 0) {
            allTurnsRef.current = [...allTurnsRef.current, ...freshTurns];
            setTurns(allTurnsRef.current);

            const incomingSpoken = freshTurns.filter(
              (t) =>
                t.sender_user_id !== user.id && Boolean(t.translated_text.trim())
            );
            if (
              incomingSpoken.length > 0 &&
              listenModeRef.current === "translated" &&
              user.auto_play_translated_tts !== false
            ) {
              ttsQueueRef.current.push(...incomingSpoken);
              void drainTtsQueue();
            }
          }
        }

        if (
          res.session.status === "ended" &&
          res.session.caller_user_id === user.id &&
          !shownConsentRef.current
        ) {
          shownConsentRef.current = true;
          const seenIds = new Set<string>();
          const sharedMedia: MemoryMediaItem[] = [];
          for (const t of allTurnsRef.current) {
            for (const att of t.attachments || []) {
              if (!seenIds.has(att.id)) {
                seenIds.add(att.id);
                sharedMedia.push(att);
              }
            }
          }
          if (sharedMedia.length > 0) {
            setSelectedMemoryMedia((prev) =>
              prev.length > 0 ? prev : sharedMedia
            );
          }
          setMemoryTitle(`Call with ${res.session.callee_name}`);
          setShowConsentModal(true);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Could not load call.");
        }
      } finally {
        syncInFlightRef.current = false;
        if (syncQueuedRef.current && !cancelled) {
          syncQueuedRef.current = false;
          void sync();
        }
      }
    };

    syncNowRef.current = sync;
    sync();
    const interval = setInterval(sync, 700);
    return () => {
      cancelled = true;
      syncNowRef.current = null;
      clearInterval(interval);
    };
  }, [callId, user]);

  // Continuous mic capture (VAD) + WebRTC live original audio over /ws/call/{room_id}
  const activeSessionId = session?.id;
  const activeRoomId = session?.room_id;
  const activeStatus = session?.status;

  useEffect(() => {
    if (!user || !activeSessionId || !activeRoomId || activeStatus !== "accepted") {
      return;
    }

    let closed = false;
    pendingIceRef.current = [];

    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
      ],
    });
    pcRef.current = pc;

    const ws = new WebSocket(`${getWsBase()}/ws/call/${encodeURIComponent(activeRoomId)}`);
    wsRef.current = ws;

    const flushPendingIce = async () => {
      while (pendingIceRef.current.length > 0 && pc.remoteDescription) {
        const cand = pendingIceRef.current.shift();
        if (cand) {
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
      }
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "ice-candidate", candidate: ev.candidate }));
      }
    };

    pc.ontrack = (ev) => {
      const audioEl = remoteAudioRef.current;
      if (!audioEl) return;
      const remoteStream = ev.streams[0] || new MediaStream([ev.track]);
      audioEl.srcObject = remoteStream;
      audioEl.muted = listenModeRef.current !== "original";
      audioEl.play().catch(() => {
        if (listenModeRef.current === "original") {
          setAutoplayBlocked(true);
        }
      });
    };

    pc.oniceconnectionstatechange = () => {
      if (closed) return;
      const st = pc.iceConnectionState;
      if (st === "connected" || st === "completed") {
        rtcStatusRef.current = "connected";
        setRtcStatus("connected");
        capturerRef.current?.setRawStreaming(false);
        rawPlayerRef.current?.setMuted(true);
      } else if (st === "checking" || st === "disconnected") {
        rtcStatusRef.current = "connecting";
        setRtcStatus("connecting");
        capturerRef.current?.setRawStreaming(true);
        rawPlayerRef.current?.setMuted(listenModeRef.current !== "original");
      } else if (st === "failed") {
        rtcStatusRef.current = "failed";
        setRtcStatus("failed");
        capturerRef.current?.setRawStreaming(true);
        rawPlayerRef.current?.setMuted(listenModeRef.current !== "original");
        if (isCaller && ws.readyState === WebSocket.OPEN) {
          pc.createOffer({ iceRestart: true })
            .then((offer) => pc.setLocalDescription(offer).then(() => offer))
            .then((offer) => {
              if (!closed && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: "offer", offer }));
              }
            })
            .catch(() => {});
        }
      }
    };

    const rawPlayer = new ContinuousAudioPlayer();
    rawPlayer.setMuted(listenModeRef.current !== "original");
    rawPlayerRef.current = rawPlayer;

    const initMic = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMicStatus("unsupported");
        pc.addTransceiver("audio", { direction: "recvonly" });
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (closed) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        stream.getAudioTracks().forEach((track) => {
          track.enabled = !mutedRef.current;
          pc.addTrack(track, stream);
        });

        const capturer = new RealtimeVoiceCapturer({
          stream,
          onUtterance: (wavBlob) => {
            if (!closed) enqueueUtteranceRef.current(wavBlob);
          },
          onRawChunk: (wavBase64) => {
            if (
              closed ||
              rtcStatusRef.current === "connected" ||
              partnerListenModeRef.current !== "original"
            ) {
              return;
            }
            const currentSession = sessionRef.current;
            if (
              !currentSession ||
              currentSession.status !== "accepted" ||
              rawUploadInFlightRef.current
            ) {
              return;
            }
            rawUploadInFlightRef.current = true;
            api
              .pushCallAudio(currentSession.id, wavBase64, "audio/wav")
              .catch(() => {})
              .finally(() => {
                rawUploadInFlightRef.current = false;
              });
          },
          onLevel: (level) => {
            if (meterBarRef.current) {
              meterBarRef.current.style.transform = `scaleX(${Math.max(0.06, level)})`;
            }
          },
          onSpeakingChange: (nextSpeaking) => {
            speakingRef.current = nextSpeaking;
            setSpeaking(nextSpeaking);
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: "voice-state",
                  muted: mutedRef.current,
                  listenMode: listenModeRef.current,
                  speaking: nextSpeaking,
                })
              );
            }
          },
        });
        capturer.setMuted(mutedRef.current);
        capturer.setVadEnabled(partnerListenModeRef.current === "translated");
        capturer.setRawStreaming(
          partnerListenModeRef.current === "original" &&
            rtcStatusRef.current !== "connected"
        );
        capturer.start();
        capturerRef.current = capturer;
        setMicStatus(mutedRef.current ? "muted" : "listening");
      } catch {
        if (!closed) {
          setMicStatus("blocked");
          pc.addTransceiver("audio", { direction: "recvonly" });
        }
      }
    };

    const mediaReadyPromise = initMic();

    const createAndSendOffer = async () => {
      await mediaReadyPromise;
      if (closed || ws.readyState !== WebSocket.OPEN) return;
      rtcStatusRef.current = "connecting";
      setRtcStatus("connecting");
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      ws.send(JSON.stringify({ type: "offer", offer }));
    };

    ws.onopen = () => {
      if (!closed) {
        rtcStatusRef.current = "waiting";
        setRtcStatus("waiting");
      }
      ws.send(
        JSON.stringify({
          type: "voice-state",
          muted: mutedRef.current,
          listenMode: listenModeRef.current,
          speaking: speakingRef.current,
        })
      );
    };

    ws.onmessage = async (ev) => {
      if (closed) return;
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "room-ready") {
          if ((msg.peer_count || 1) >= 2 && isCaller) {
            await createAndSendOffer();
          }
        } else if (msg.type === "peer-joined") {
          ws.send(
            JSON.stringify({
              type: "voice-state",
              muted: mutedRef.current,
              listenMode: listenModeRef.current,
              speaking: speakingRef.current,
            })
          );
          if (isCaller) {
            await createAndSendOffer();
          }
        } else if (msg.type === "peer-left") {
          setPartnerVoiceState(null);
          setRtcStatus("waiting");
        } else if (msg.type === "offer") {
          await mediaReadyPromise;
          if (closed) return;
          setRtcStatus("connecting");
          await pc.setRemoteDescription(new RTCSessionDescription(msg.offer));
          await flushPendingIce();
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "answer", answer }));
          }
        } else if (msg.type === "answer") {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.answer));
          await flushPendingIce();
        } else if (msg.type === "ice-candidate" && msg.candidate) {
          if (pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
          } else {
            pendingIceRef.current.push(msg.candidate);
          }
        } else if (msg.type === "voice-state") {
          setPartnerVoiceState({
            muted: Boolean(msg.muted),
            listenMode: msg.listenMode === "original" ? "original" : "translated",
            speaking: Boolean(msg.speaking),
          });
        } else if (msg.type === "turn-added") {
          void syncNowRef.current?.();
        }
      } catch {
        // ignore transient signaling parse/state errors
      }
    };

    return () => {
      closed = true;
      stopAllSpeechPlayback();
      ttsQueueRef.current = [];
      utteranceQueueRef.current = [];
      rawPlayerRef.current?.stop();
      rawPlayerRef.current = null;
      capturerRef.current?.stop();
      capturerRef.current = null;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      pc.close();
      pcRef.current = null;
      ws.close();
      wsRef.current = null;
      rtcStatusRef.current = "idle";
      setRtcStatus("idle");
      setSpeaking(false);
    };
  }, [user, activeSessionId, activeRoomId, activeStatus, isCaller, micRetryNonce]);

  // Continuous Original Voice HTTP relay receiver when WebRTC direct P2P is not connected
  useEffect(() => {
    if (
      !user ||
      !activeSessionId ||
      activeStatus !== "accepted" ||
      listenMode !== "original" ||
      rtcStatus === "connected"
    ) {
      return;
    }

    let cancelled = false;
    let inFlight = false;
    const player = rawPlayerRef.current;
    player?.setMuted(false);

    const pollAudio = async () => {
      if (cancelled || inFlight || rtcStatusRef.current === "connected") return;
      inFlight = true;
      try {
        const res = await api.pullCallAudio(
          activeSessionId,
          lastAudioSeqRef.current
        );
        if (cancelled) return;
        if (res.latest_seq > lastAudioSeqRef.current) {
          lastAudioSeqRef.current = res.latest_seq;
        }
        for (const chunk of res.chunks) {
          await rawPlayerRef.current?.enqueueBase64Wav(chunk.audio_base64);
        }
      } catch {
        // ignore transient relay errors
      } finally {
        inFlight = false;
      }
    };

    void pollAudio();
    const timer = setInterval(pollAudio, 260);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [user, activeSessionId, activeStatus, listenMode, rtcStatus]);

  // Call duration timer once accepted
  useEffect(() => {
    if (session?.status !== "accepted") return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [session?.status]);

  // Load AI starters + latest memory for caller, or match caller's card for callee
  useEffect(() => {
    if (!user || !session) return;
    let cancelled = false;
    if (session.caller_user_id === user.id) {
      api
        .getConversationStarters({
          member_id: session.member_id,
          mode_focus: assistantFocus,
          caller_language: session.caller_language,
        })
        .then((res) => {
          if (!cancelled) setStarters(res.starters);
        })
        .catch(() => {});

      api
        .getLatestMemory(session.member_id)
        .then((res) => {
          if (!cancelled) setLastMemory(res.latest);
        })
        .catch(() => {});
    } else {
      api
        .listFamily()
        .then((list: FamilyMember[]) => {
          if (cancelled) return;
          const callerName = session.caller_name.trim().toLowerCase();
          const match = list.find(
            (m) => m.name.trim().toLowerCase() === callerName
          );
          if (match) setCalleeMatchedMemberId(match.id);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [user, session, assistantFocus]);

  const sendMessage = async (
    textInput: string,
    attachmentsToSend: MemoryMediaItem[] = []
  ) => {
    const text = textInput.trim();
    if ((!text && attachmentsToSend.length === 0) || !session) return;
    setSending(true);
    setActionError(null);
    try {
      await api.sendCallTurn(session.id, {
        text,
        attachments: attachmentsToSend,
        source_language: myLang,
        target_language: partnerLang,
      });
      sendWsPayload({ type: "turn-added" });
      await syncNowRef.current?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0 || !session) return;
    const files = Array.from(fileList);
    e.target.value = "";

    setUploadingFiles(true);
    setActionError(null);
    try {
      const uploaded = await api.uploadCallAttachments(session.id, files);
      setPendingAttachments((prev) => [...prev, ...uploaded].slice(0, 6));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not upload file.");
    } finally {
      setUploadingFiles(false);
    }
  };

  const handleAddAttachmentToMemory = (item: MemoryMediaItem) => {
    setSelectedMemoryMedia((prev) =>
      prev.some((m) => m.id === item.id) ? prev : [...prev, item]
    );
    if (!memoryTitle) {
      setMemoryTitle(item.filename || `Shared with ${partnerName}`);
    }
    if (!memoryNotes) {
      setMemoryNotes(
        turns
          .filter((t) => t.original_text)
          .map((t) => `${t.sender_name}: ${t.original_text}`)
          .join("\n") || `Shared ${item.filename} during call with ${partnerName}.`
      );
    }
    setMemorySaved(false);
    setShowConsentModal(true);
  };

  const toggleMute = () => {
    const nextMuted = !mutedRef.current;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    capturerRef.current?.resume();
    capturerRef.current?.setMuted(nextMuted);
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    if (localStreamRef.current) {
      setMicStatus(nextMuted ? "muted" : "listening");
    }
    sendWsPayload({
      type: "voice-state",
      muted: nextMuted,
      listenMode: listenModeRef.current,
      speaking: false,
    });
  };

  const handleListenModeChange = (nextMode: ListenMode) => {
    listenModeRef.current = nextMode;
    setListenMode(nextMode);
    capturerRef.current?.resume();
    if (nextMode === "original") {
      ttsQueueRef.current = [];
      stopAllSpeechPlayback();
      capturerRef.current?.setPaused(false);
      rawPlayerRef.current?.setMuted(rtcStatusRef.current === "connected");
      void rawPlayerRef.current?.resume().then((ok) => {
        if (!ok && rtcStatusRef.current !== "connected") {
          setAutoplayBlocked(true);
        }
      });
    } else {
      rawPlayerRef.current?.setMuted(true);
    }
    const audioEl = remoteAudioRef.current;
    if (audioEl) {
      audioEl.muted = nextMode !== "original";
      if (nextMode === "original") {
        audioEl
          .play()
          .then(() => setAutoplayBlocked(false))
          .catch(() => setAutoplayBlocked(true));
      } else {
        setAutoplayBlocked(false);
      }
    }
    sendWsPayload({
      type: "voice-state",
      muted: mutedRef.current,
      listenMode: nextMode,
      speaking: speakingRef.current,
    });
    if (session) {
      api
        .updateCallListenMode(session.id, nextMode)
        .then((updated) => {
          setSession(updated);
          sendWsPayload({ type: "turn-added" });
        })
        .catch(() => {});
    }
  };

  const handleEnableAudioPlayback = () => {
    capturerRef.current?.resume();
    void rawPlayerRef.current?.resume().then((ok) => {
      if (ok) setAutoplayBlocked(false);
    });
    const audioEl = remoteAudioRef.current;
    if (audioEl) {
      audioEl.muted = listenModeRef.current !== "original";
      audioEl
        .play()
        .then(() => setAutoplayBlocked(false))
        .catch(() => {});
    }
  };

  const handleLanguageChange = async (nextLang: LanguageCode) => {
    if (!session) return;
    try {
      const updated = await api.updateCallLanguage(session.id, nextLang);
      setSession(updated);
    } catch {
      // ignore
    }
  };

  const handleEndCall = async () => {
    if (!session) return;
    try {
      const ended = await api.endCall(session.id);
      setSession(ended);
      if (isCaller) {
        const lastTurn = turns[turns.length - 1];
        await api
          .touchFamilyContact(
            session.member_id,
            lastTurn && lastTurn.translated_text
              ? lastTurn.translated_text.slice(0, 180)
              : ""
          )
          .catch(() => {});
        setMemoryNotes(
          turns
            .filter((t) => t.original_text)
            .map((t) => `${t.sender_name}: ${t.original_text}`)
            .join("\n")
        );
        setMemoryTitle(`Call with ${session.callee_name}`);
        setSelectedMemoryMedia(allCallAttachments);
        shownConsentRef.current = true;
        setShowConsentModal(true);
      }
    } catch {
      // ignore
    }
  };

  const handleSaveConsentedMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !memoryTargetMemberId || !callerConsent || !calleeConsent) {
      setConsentError("Both participants must consent.");
      return;
    }
    setSavingMemory(true);
    setConsentError(null);
    try {
      await api.createMemory({
        member_id: memoryTargetMemberId,
        title: memoryTitle.trim() || `Call with ${partnerName}`,
        notes:
          memoryNotes.trim() ||
          `Shared moment during call with ${partnerName}.`,
        memory_type: memoryType,
        mood: memoryMood,
        tags: [],
        media: selectedMemoryMedia,
        caller_consent: callerConsent,
        callee_consent: calleeConsent,
        generate_ai_summary: generateSummary,
        call_transcript: turns
          .filter((t) => t.original_text)
          .map((t) => ({
            speaker: t.sender_name,
            original_text: t.original_text,
            translated_text: t.translated_text,
          })),
      });
      setMemorySaved(true);
    } catch (err) {
      setConsentError(err instanceof Error ? err.message : "Could not save memory.");
    } finally {
      setSavingMemory(false);
    }
  };

  if (loadError) {
    return (
      <div className="max-w-md mx-auto rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-8 text-center space-y-4">
        <p className="font-bold">{loadError}</p>
        <Link
          href="/"
          className="inline-block px-5 py-2.5 rounded-[10px] bg-[var(--cfm-coral)] text-white text-sm font-bold"
        >
          Back
        </Link>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="h-80 rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] animate-pulse" />
    );
  }

  const formattedTimer = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(
    seconds % 60
  ).padStart(2, "0")}`;

  return (
    <div
      className="min-h-screen w-full px-4 sm:px-6 lg:px-10 py-5 sm:py-7 space-y-5 transition-colors duration-500"
      style={{
        background:
          listenMode === "original" && session.status === "accepted"
            ? "linear-gradient(155deg, #254333 0%, #355C46 58%, #47785C 100%)"
            : "linear-gradient(155deg, #C4472D 0%, #E66449 48%, #F4976C 100%)",
      }}
    >
      <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FFF8ED]/20 hover:bg-[#FFF8ED]/30 backdrop-blur-sm text-sm font-bold text-[#FFF8ED]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back Home
        </Link>
        <ModeBadge mode={systemStatus?.mode ?? "demo"} />
      </div>

      {/* Ringing / Declined / Ended States */}
      {session.status === "ringing" && (
        <div
          className="max-w-md mx-auto rounded-[28px] border border-[var(--fm-coral-border)] p-9 text-center space-y-6 shadow-[var(--shadow-lift)] animate-warm-fade-up relative overflow-hidden"
          style={{
            background:
              "linear-gradient(160deg, #FFFBF6 0%, #FFF1E8 55%, #FFF7DE 100%)",
          }}
        >
          <div className="relative flex flex-col items-center">
            <div className="relative w-28 h-28 flex items-center justify-center">
              <span className="absolute inset-0 rounded-full bg-[var(--fm-coral)]/20 animate-ring-ripple" />
              <div className="relative rounded-[28px] p-1 bg-white shadow-[var(--shadow-card)]">
                <FamilyAvatar
                  style={isCaller ? "warm-mom" : "warm-dad"}
                  size={84}
                />
              </div>
            </div>
            <div className="mt-4">
              <AudioWaveform
                active={Boolean(session.callee_registered)}
                tone="coral"
                bars={7}
                height={24}
              />
            </div>
          </div>
          <div>
            <span className="inline-block px-3 py-1 rounded-full bg-[var(--fm-sun-soft)] text-[var(--fm-sun-ink)] text-xs font-bold mb-2">
              {session.callee_registered ? "Calling family..." : "Not yet joined"}
            </span>
            <h1 className="font-display text-3xl font-extrabold text-[var(--fm-ink)]">
              {session.callee_registered
                ? `Ringing ${partnerName}...`
                : `${partnerName} hasn't joined Famili`}
            </h1>
            <p className="text-sm text-[var(--fm-ink-2)] mt-1.5">
              {session.callee_registered
                ? `Waiting for ${partnerName} to pick up on their device.`
                : "Add their registered email or phone number on their profile card so you can ring them directly."}
            </p>
          </div>

          <button
            type="button"
            onClick={handleEndCall}
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[var(--fm-coral-deep)] hover:bg-[var(--cfm-coral-danger-hover)] text-white text-sm font-bold cursor-pointer shadow-[var(--shadow-coral)]"
          >
            <PhoneOff className="w-4 h-4" />
            Cancel Call
          </button>
        </div>
      )}

      {session.status === "declined" && (
        <div className="max-w-md mx-auto home-card p-9 text-center space-y-4">
          <h1 className="font-display text-2xl font-extrabold">{partnerName} couldn&apos;t pick up</h1>
          <p className="text-sm text-[var(--fm-muted)]">You can try again later or send a quick voice postcard.</p>
          <Link
            href="/"
            className="inline-block px-6 py-3 rounded-full home-btn-coral text-sm font-bold"
          >
            Back Home
          </Link>
        </div>
      )}

      {session.status === "ended" && !showConsentModal && (
        <div className="max-w-md mx-auto home-card p-9 text-center space-y-4">
          <h1 className="font-display text-2xl font-extrabold">Call Ended</h1>
          <p className="text-sm text-[var(--fm-muted)]">Hope that hello made your day a little warmer.</p>
          <Link
            href="/"
            className="inline-block px-6 py-3 rounded-full home-btn-coral text-sm font-bold"
          >
            Back Home
          </Link>
        </div>
      )}

      {/* Active Connected 2-Person Call */}
      {session.status === "accepted" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <audio
            ref={remoteAudioRef}
            autoPlay
            playsInline
            className="w-0 h-0 opacity-0 pointer-events-none"
          />
          <section className="lg:col-span-7 space-y-4">
            <div
              className="rounded-[28px] border border-[var(--fm-border)] p-5 sm:p-6 shadow-[var(--shadow-card)] space-y-5"
              style={{
                background:
                  listenMode === "translated"
                    ? "linear-gradient(155deg, #FFFBF6 0%, #FFF2EA 60%, #FFF7E0 100%)"
                    : "linear-gradient(155deg, #FFFBF6 0%, #EFF9F3 60%, #E8F3FC 100%)",
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="relative">
                    {(speaking || partnerVoiceState?.speaking) && (
                      <span className="absolute -inset-1.5 rounded-[24px] border-2 border-[var(--fm-coral)]/50 animate-gentle-pulse" />
                    )}
                    <FamilyAvatar
                      style={isCaller ? "warm-mom" : "warm-dad"}
                      size={senior ? 78 : 66}
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-2.5 h-2.5 rounded-full bg-[var(--fm-leaf)] animate-gentle-pulse" />
                      <span className="font-mono-label text-xs font-bold text-[var(--fm-leaf-ink)]">
                        Connected • {formattedTimer}
                      </span>
                    </div>
                    <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--fm-ink)] mt-0.5">
                      {partnerName}
                    </h1>
                    <div className="flex items-center gap-2.5 mt-0.5">
                      <p className="text-xs font-semibold text-[var(--fm-muted)]">
                        Speaks {getLanguageMeta(partnerLang).name}
                      </p>
                      <AudioWaveform
                        active={Boolean(speaking || partnerVoiceState?.speaking || translatingVoice)}
                        tone={listenMode === "translated" ? "coral" : "leaf"}
                        bars={5}
                        height={16}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={toggleMute}
                    disabled={micStatus === "unsupported" || micStatus === "blocked"}
                    className={`inline-flex items-center gap-2 rounded-full font-bold px-5 py-3 text-sm cursor-pointer disabled:opacity-50 ${
                      muted
                        ? "bg-[var(--fm-coral-soft)] text-[var(--fm-coral-ink)] border border-[var(--fm-coral-border)]"
                        : "bg-[var(--fm-leaf-soft)] text-[var(--fm-leaf-ink)] border border-[var(--fm-leaf-border)]"
                    }`}
                  >
                    {muted ? (
                      <>
                        <MicOff className="w-4 h-4" />
                        Unmute
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4" />
                        Mute
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleEndCall}
                    className="inline-flex items-center gap-2 rounded-full bg-[var(--fm-coral-deep)] hover:bg-[var(--cfm-coral-danger-hover)] text-white font-bold px-5 py-3 text-sm cursor-pointer shadow-[var(--shadow-coral)]"
                  >
                    <PhoneOff className="w-4 h-4" />
                    End Call
                  </button>
                </div>
              </div>

              {/* Continuous Audio Mode Toggle: Translated Voice vs Original Voice (No Filter) */}
              <div className="rounded-[20px] bg-[var(--fm-paper)]/85 border border-[var(--fm-border)] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--fm-ink-2)]">
                    How you listen to {partnerName}
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--fm-muted)]">
                    {rtcStatus === "connected"
                      ? "Direct live audio"
                      : listenMode === "original"
                        ? "Live audio relay active"
                        : rtcStatus === "connecting"
                          ? "Connecting direct audio..."
                          : "Live audio ready"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5 bg-[var(--fm-ivory-warm)] p-1 rounded-full border border-[var(--fm-border)]">
                  <button
                    type="button"
                    onClick={() => handleListenModeChange("translated")}
                    className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full text-xs font-bold cursor-pointer transition-all ${
                      listenMode === "translated"
                        ? "bg-[var(--fm-coral)] text-white shadow-xs"
                        : "text-[var(--fm-muted)] hover:text-[var(--fm-ink)]"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Translated Voice (AI)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleListenModeChange("original")}
                    className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full text-xs font-bold cursor-pointer transition-all ${
                      listenMode === "original"
                        ? "bg-[var(--fm-leaf)] text-white shadow-xs"
                        : "text-[var(--fm-muted)] hover:text-[var(--fm-ink)]"
                    }`}
                  >
                    <Radio className="w-3.5 h-3.5" />
                    Original Voice
                  </button>
                </div>

                {/* Real-time Mic Capture Bar + Partner State */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-block w-2 h-2 rounded-full ${
                        micStatus === "listening"
                          ? speaking
                            ? "bg-[var(--cfm-coral)] animate-pulse"
                            : "bg-[var(--cfm-sage)]"
                          : "bg-[var(--cfm-navy-muted)]"
                      }`}
                    />
                    <span className="font-semibold text-[var(--cfm-navy)]">
                      {micStatus === "listening"
                        ? speaking
                          ? "Speaking live..."
                          : "Mic live • Capturing continuously"
                        : micStatus === "muted"
                          ? "Mic muted"
                          : micStatus === "connecting"
                            ? "Starting microphone..."
                            : micStatus === "blocked"
                              ? "Microphone blocked"
                              : "Mic needs localhost or HTTPS"}
                    </span>
                    {micStatus === "listening" && (
                      <div className="w-16 h-1.5 rounded-full bg-white border border-[var(--cfm-border)] overflow-hidden">
                        <div
                          ref={meterBarRef}
                          className="h-full w-full origin-left bg-[var(--cfm-sage)] transition-transform duration-75"
                          style={{ transform: "scaleX(0.06)" }}
                        />
                      </div>
                    )}
                    {micStatus === "blocked" && (
                      <button
                        type="button"
                        onClick={() => {
                          setMicStatus("connecting");
                          setMicRetryNonce((n) => n + 1);
                        }}
                        className="px-2 py-0.5 rounded-[6px] bg-white border border-[var(--cfm-border)] text-[11px] font-bold cursor-pointer"
                      >
                        Retry Mic
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {autoplayBlocked && listenMode === "original" && (
                      <button
                        type="button"
                        onClick={handleEnableAudioPlayback}
                        className="px-2.5 py-0.5 rounded-[6px] bg-[var(--cfm-coral)] text-white text-[11px] font-bold cursor-pointer"
                      >
                        Tap to hear live voice
                      </button>
                    )}
                    <span className="text-[11px] text-[var(--cfm-navy-muted)]">
                      {partnerListenMode === "original"
                        ? `${partnerName} hears your Original Voice`
                        : translatingVoice
                          ? "Translating your voice..."
                          : `Translating your voice → ${getLanguageMeta(partnerLang).shortTag}`}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--cfm-navy-muted)] mb-1">
                  Your Language ({user?.name})
                </label>
                <select
                  value={myLang}
                  onChange={(e) => handleLanguageChange(e.target.value as LanguageCode)}
                  className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3 py-2 text-sm font-semibold"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name} ({l.nativeName})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Live Directional Captions & Shared Media */}
            <div className="home-card p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold">Live Captions &amp; Sharing</h2>
                <span className="text-xs font-semibold text-[var(--cfm-navy-muted)]">
                  {getLanguageMeta(myLang).shortTag} ↔ {getLanguageMeta(partnerLang).shortTag}
                </span>
              </div>

              {actionError && (
                <div className="rounded-[10px] bg-[var(--cfm-coral-soft)] text-[var(--cfm-coral-ink)] px-3 py-2 text-xs font-semibold">
                  {actionError}
                </div>
              )}

              {/* Memory-to-Call Loop */}
              {isCaller && lastMemory && (
                <div className="rounded-[12px] bg-[var(--cfm-marigold-soft)] border border-[var(--cfm-marigold-border-soft)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs">
                    <span className="font-bold text-[var(--cfm-marigold-ink)]">
                      Last memory:
                    </span>{" "}
                    <span>{lastMemory.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      sendMessage(
                        `Last time we talked about ${lastMemory.title} — how has that been going?`
                      )
                    }
                    className="px-2.5 py-1 rounded-[8px] bg-[var(--cfm-navy)] text-white text-[11px] font-bold cursor-pointer"
                  >
                    Ask About This
                  </button>
                </div>
              )}

              <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                {turns.length === 0 ? (
                  <div className="rounded-[12px] border border-dashed border-[var(--cfm-border)] bg-[var(--cfm-cream)] p-6 text-center text-sm text-[var(--cfm-navy-muted)]">
                    Just start speaking — your voice is captured live in real time. Or type or{" "}
                    <strong>Attach</strong> a photo, video, or document.
                  </div>
                ) : (
                  turns.map((t) => {
                    const isMine = t.sender_user_id === user?.id;
                    return (
                      <div
                        key={t.seq}
                        className={`rounded-[12px] p-4 border space-y-2 ${
                          isMine
                            ? "bg-[var(--cfm-navy-wash)] border-[var(--cfm-navy-border)]"
                            : "bg-[var(--cfm-coral-wash)] border-[var(--cfm-coral-tint)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--cfm-navy-muted)]">
                            {isMine ? "You" : t.sender_name}
                          </span>
                          {!isMine && t.translated_text && (
                            <button
                              type="button"
                              onClick={() =>
                                playBase64AudioOrBrowser({
                                  audioBase64: t.audio_base64,
                                  mimeType: t.audio_mime_type,
                                  text: t.translated_text,
                                  language: t.target_language,
                                  useBrowserFallback: t.use_browser_speech_fallback,
                                })
                              }
                              className="p-1 rounded-lg hover:bg-white cursor-pointer"
                              title="Replay audio"
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        {t.original_text && (
                          <>
                            <p className={`font-semibold text-[var(--cfm-navy)] ${senior ? "text-xl" : "text-base"}`}>
                              {isMine ? t.original_text : t.translated_text}
                            </p>
                            <p className="text-xs text-[var(--cfm-navy-muted)]">
                              {isMine
                                ? `${getLanguageMeta(t.target_language).name}: ${t.translated_text}`
                                : `${getLanguageMeta(t.source_language).name}: ${t.original_text}`}
                            </p>
                          </>
                        )}

                        {/* Shared Images / Videos / Audio / Documents */}
                        {t.attachments && t.attachments.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                            {t.attachments.map((att) => {
                              const src = resolveMediaUrl(att.url);
                              const alreadyAdded = selectedMemoryMedia.some(
                                (m) => m.id === att.id
                              );
                              return (
                                <div
                                  key={att.id}
                                  className="rounded-[10px] border border-[var(--cfm-border)] bg-white overflow-hidden"
                                >
                                  {att.media_type === "image" ? (
                                    <a href={src} target="_blank" rel="noopener noreferrer">
                                      <img
                                        src={src}
                                        alt={att.filename}
                                        className="w-full h-36 object-cover"
                                      />
                                    </a>
                                  ) : att.media_type === "video" ? (
                                    <video
                                      src={src}
                                      controls
                                      className="w-full h-36 object-cover bg-black"
                                    />
                                  ) : att.media_type === "audio" ? (
                                    <div className="p-2.5 space-y-1">
                                      <p className="text-xs font-semibold truncate">{att.filename}</p>
                                      <audio src={src} controls className="w-full h-8" />
                                    </div>
                                  ) : (
                                    <a
                                      href={src}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="p-3 flex items-center gap-2 hover:bg-[var(--cfm-cream)]"
                                    >
                                      <FileText className="w-5 h-5 text-[var(--cfm-coral)] shrink-0" />
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold truncate">{att.filename}</p>
                                        <p className="text-[11px] text-[var(--cfm-navy-muted)]">
                                          {(att.size_bytes / 1024).toFixed(0)} KB • Open
                                        </p>
                                      </div>
                                    </a>
                                  )}

                                  {memoryTargetMemberId && (
                                    <div className="px-2.5 py-1.5 border-t border-[var(--cfm-border)] bg-[var(--cfm-cream)] flex items-center justify-between">
                                      <span className="text-[11px] text-[var(--cfm-navy-muted)] truncate max-w-[110px]">
                                        {att.filename}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleAddAttachmentToMemory(att)}
                                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--cfm-coral)] hover:underline cursor-pointer"
                                      >
                                        {alreadyAdded ? (
                                          <>
                                            <Check className="w-3 h-3" /> In Memory
                                          </>
                                        ) : (
                                          <>
                                            <BookmarkPlus className="w-3 h-3" /> Add to Memories
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Pending File Chips */}
              {pendingAttachments.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--cfm-border)]">
                  {pendingAttachments.map((att) => (
                    <span
                      key={att.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--cfm-cream)] border border-[var(--cfm-border)]"
                    >
                      <span className="truncate max-w-[140px]">{att.filename}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingAttachments((prev) =>
                            prev.filter((m) => m.id !== att.id)
                          )
                        }
                        className="cursor-pointer hover:text-[var(--cfm-coral-danger)]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const text = draftText;
                  const files = pendingAttachments;
                  setDraftText("");
                  setPendingAttachments([]);
                  sendMessage(text, files);
                }}
                className="flex flex-wrap gap-2 pt-2 border-t border-[var(--cfm-border)]"
              >
                <button
                  type="button"
                  onClick={toggleMute}
                  disabled={micStatus === "unsupported" || micStatus === "blocked"}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-[12px] text-sm font-bold cursor-pointer disabled:opacity-50 ${
                    muted
                      ? "bg-[var(--cfm-coral-soft)] text-[var(--cfm-coral-ink)] border border-[var(--cfm-coral-tint)]"
                      : "bg-[var(--cfm-sage-soft)] text-[var(--cfm-sage-ink)] border border-[var(--cfm-sage-border)]"
                  }`}
                  title={muted ? "Unmute microphone" : "Mute microphone"}
                >
                  {muted ? (
                    <>
                      <MicOff className="w-4 h-4" />
                      <span className="hidden sm:inline">Muted</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4" />
                      <span className="hidden sm:inline">Mic On</span>
                    </>
                  )}
                </button>

                <label
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-[12px] border border-[var(--cfm-border)] bg-white hover:bg-[var(--cfm-sand)] text-sm font-bold cursor-pointer"
                  title="Share image, video, audio, or document"
                >
                  <Paperclip className="w-4 h-4 text-[var(--cfm-coral)]" />
                  <span className="hidden sm:inline">
                    {uploadingFiles ? "Uploading..." : "Attach"}
                  </span>
                  <input
                    type="file"
                    accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.csv,.xls,.xlsx"
                    multiple
                    disabled={uploadingFiles}
                    onChange={handleFileAttach}
                    className="hidden"
                  />
                </label>

                <input
                  type="text"
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder={`Message in ${getLanguageMeta(myLang).name}...`}
                  className="flex-1 min-w-[140px] rounded-[12px] border border-[var(--cfm-border)] bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--cfm-coral)]"
                />

                <button
                  type="submit"
                  disabled={
                    sending || (!draftText.trim() && pendingAttachments.length === 0)
                  }
                  className="inline-flex items-center gap-1.5 rounded-[12px] bg-[var(--cfm-coral)] hover:bg-[var(--cfm-coral-hover)] text-white font-bold px-5 py-2.5 text-sm cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  Send
                </button>
              </form>
            </div>
          </section>

          {/* AI Prompts for Caller */}
          {isCaller && (
            <aside className="lg:col-span-5">
              <div className="home-card p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2 font-display text-lg font-bold">
                  <Sparkles className="w-4 h-4 text-[var(--cfm-coral)]" />
                  Conversation Prompts
                </div>

                <div className="grid grid-cols-3 gap-1 bg-[var(--cfm-cream)] p-1 rounded-[12px] border border-[var(--cfm-border)]">
                  {[
                    { id: "starter", label: "Starters" },
                    { id: "silence_breaker", label: "Silence" },
                    { id: "gentle_checkin", label: "Check-In" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() =>
                        setAssistantFocus(
                          tab.id as "starter" | "silence_breaker" | "gentle_checkin"
                        )
                      }
                      className={`py-1.5 rounded-[10px] text-xs font-bold cursor-pointer ${
                        assistantFocus === tab.id
                          ? "bg-white text-[var(--cfm-navy)] shadow-xs"
                          : "text-[var(--cfm-navy-muted)]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-3">
                  {starters.map((st) => (
                    <div
                      key={st.id}
                      className="rounded-[12px] bg-[var(--cfm-cream)] border border-[var(--cfm-border)] p-3.5 space-y-2"
                    >
                      <p className="font-semibold text-sm">{st.prompt_caller_language}</p>
                      <p className="text-xs text-[var(--cfm-coral-ink)]">{st.prompt_member_language}</p>
                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            speakWithBrowser(st.prompt_member_language, partnerLang)
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--cfm-navy-muted)] cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          Listen
                        </button>
                        <button
                          type="button"
                          onClick={() => sendMessage(st.prompt_caller_language)}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-[10px] bg-[var(--cfm-navy)] text-white text-xs font-bold cursor-pointer"
                        >
                          <MessageSquareHeart className="w-3.5 h-3.5" />
                          Send
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </aside>
          )}
        </div>
      )}

      {/* Consent Memory Modal (Mid-Call Attachment Save OR Post-Call Save) */}
      {showConsentModal && (
        <div
          className="fixed inset-0 z-50 bg-[var(--cfm-overlay-soft)] backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-md w-full rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            {memorySaved ? (
              <div className="text-center py-4 space-y-4">
                <CheckCircle2 className="w-12 h-12 mx-auto text-[var(--cfm-sage)]" />
                <h2 className="font-display text-2xl font-bold">Memory Saved</h2>
                <p className="text-xs text-[var(--cfm-navy-muted)]">
                  Synced to both your and {partnerName}&apos;s Memory Journals.
                </p>
                <div className="flex justify-center gap-3">
                  <Link
                    href="/memories"
                    className="px-5 py-2.5 rounded-[10px] bg-[var(--cfm-coral)] text-white text-sm font-bold"
                  >
                    Memories
                  </Link>
                  {session.status === "accepted" ? (
                    <button
                      type="button"
                      onClick={() => setShowConsentModal(false)}
                      className="px-5 py-2.5 rounded-[10px] border border-[var(--cfm-border)] bg-white text-sm font-semibold cursor-pointer"
                    >
                      Back to Call
                    </button>
                  ) : (
                    <Link
                      href="/"
                      className="px-5 py-2.5 rounded-[10px] border border-[var(--cfm-border)] bg-white text-sm font-semibold"
                    >
                      Dashboard
                    </Link>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveConsentedMemory} className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="w-6 h-6 text-[var(--cfm-coral)]" />
                    <h2 className="font-display text-xl font-bold">Save Call Memory?</h2>
                  </div>
                  {session.status === "accepted" && (
                    <button
                      type="button"
                      onClick={() => setShowConsentModal(false)}
                      className="p-1 rounded-full hover:bg-[var(--cfm-sand)] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {consentError && (
                  <div className="rounded-[10px] bg-[var(--cfm-coral-soft)] text-[var(--cfm-coral-ink)] px-3 py-2 text-xs font-semibold">
                    {consentError}
                  </div>
                )}

                <div className="rounded-[12px] bg-[var(--cfm-cream)] border border-[var(--cfm-border)] p-3.5 space-y-2">
                  <label className="flex items-center gap-2.5 text-sm font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={callerConsent}
                      onChange={(e) => setCallerConsent(e.target.checked)}
                      className="w-4 h-4 accent-[var(--cfm-coral)]"
                    />
                    {user?.name || "You"} consent
                  </label>
                  <label className="flex items-center gap-2.5 text-sm font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={calleeConsent}
                      onChange={(e) => setCalleeConsent(e.target.checked)}
                      className="w-4 h-4 accent-[var(--cfm-coral)]"
                    />
                    {partnerName} consents
                  </label>
                  <label className="flex items-center gap-2.5 text-xs text-[var(--cfm-navy-muted)] cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={generateSummary}
                      onChange={(e) => setGenerateSummary(e.target.checked)}
                      className="w-4 h-4 accent-[var(--cfm-sage)]"
                    />
                    Generate short summary
                  </label>
                </div>

                {selectedMemoryMedia.length > 0 && (
                  <div className="rounded-[12px] bg-[var(--cfm-cream)] border border-[var(--cfm-border)] p-3 space-y-2">
                    <div className="text-xs font-bold uppercase text-[var(--cfm-navy-muted)]">
                      Shared Files to Include ({selectedMemoryMedia.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedMemoryMedia.map((att) => (
                        <span
                          key={att.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-white border border-[var(--cfm-border)]"
                        >
                          <span className="truncate max-w-[140px]">{att.filename}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedMemoryMedia((prev) =>
                                prev.filter((m) => m.id !== att.id)
                              )
                            }
                            className="cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <input
                  type="text"
                  value={memoryTitle}
                  onChange={(e) => setMemoryTitle(e.target.value)}
                  placeholder="Title"
                  className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm"
                />

                <textarea
                  rows={2}
                  value={memoryNotes}
                  onChange={(e) => setMemoryNotes(e.target.value)}
                  placeholder="Notes"
                  className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm"
                />

                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={memoryType}
                    onChange={(e) => setMemoryType(e.target.value as MemoryType)}
                    className="rounded-[10px] border border-[var(--cfm-border)] bg-white px-3 py-2 text-sm font-semibold"
                  >
                    <option value="story">Story / Blessing</option>
                    <option value="recipe">Family Recipe</option>
                    <option value="care_note">Care &amp; Health</option>
                    <option value="general">Moment</option>
                  </select>

                  <select
                    value={memoryMood}
                    onChange={(e) => setMemoryMood(e.target.value)}
                    className="rounded-[10px] border border-[var(--cfm-border)] bg-white px-3 py-2 text-sm"
                  >
                    <option value="warm">Warm</option>
                    <option value="joyful">Joyful</option>
                    <option value="grateful">Grateful</option>
                    <option value="nostalgic">Nostalgic</option>
                  </select>
                </div>

                <div className="flex items-center justify-between pt-2">
                  {session.status === "accepted" ? (
                    <button
                      type="button"
                      onClick={() => setShowConsentModal(false)}
                      className="px-4 py-2 rounded-[10px] border border-[var(--cfm-border)] bg-white text-sm font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  ) : (
                    <Link
                      href="/"
                      className="px-4 py-2 rounded-[10px] border border-[var(--cfm-border)] bg-white text-sm font-semibold"
                    >
                      Skip
                    </Link>
                  )}
                  <button
                    type="submit"
                    disabled={savingMemory || !callerConsent || !calleeConsent}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-[10px] bg-[var(--cfm-coral)] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Heart className="w-4 h-4" />
                    Save
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
