import React, { useEffect, useRef, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { motion } from 'framer-motion';
import { Send } from 'lucide-react';
import type { User } from 'firebase/auth';
import { createSafeId, db, handleFirestoreError, OperationType } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  formatTimestamp,
  type Application,
  type ApplicationMessage,
} from '../types';

interface MessageThreadProps {
  application: Application;
  viewerRole: 'recruiter' | 'candidate';
  currentUser: User;
}

export function MessageThread({
  application,
  viewerRole,
  currentUser,
}: MessageThreadProps) {
  const [messages, setMessages] = useState<ApplicationMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const uid = currentUser.uid;
    const path = `applications/${application.id}/messages`;
    const filterField = viewerRole === 'recruiter' ? 'recruiterId' : 'applicantId';

    const q = query(
      collection(db, 'applications', application.id, 'messages'),
      where(filterField, '==', uid),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: ApplicationMessage[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              applicationId: String(data.applicationId ?? application.id),
              jobId: String(data.jobId ?? application.jobId),
              recruiterId: String(data.recruiterId ?? application.recruiterId),
              applicantId: String(data.applicantId ?? application.applicantId),
              senderId: String(data.senderId ?? ''),
              senderRole: (data.senderRole === 'recruiter' ? 'recruiter' : 'candidate') as
                | 'recruiter'
                | 'candidate',
              senderName: String(data.senderName ?? ''),
              body: String(data.body ?? ''),
              createdAt: data.createdAt ?? null,
            };
          })
          .sort((a, b) => {
            const aTime = a.createdAt ? a.createdAt.toMillis() : Date.now();
            const bTime = b.createdAt ? b.createdAt.toMillis() : Date.now();
            return aTime - bTime;
          });
        setMessages(items);
        setLoading(false);
        setError(null);
      },
      (err) => {
        setLoading(false);
        setError('Unable to load message thread.');
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch {
          // logged by handleFirestoreError
        }
      }
    );

    return unsubscribe;
  }, [
    application.id,
    application.jobId,
    application.recruiterId,
    application.applicantId,
    currentUser.uid,
    viewerRole,
  ]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (trimmed.length > BLUEPRINT_LIMITS.MESSAGE_BODY_MAX) {
      setError(`Message must be under ${BLUEPRINT_LIMITS.MESSAGE_BODY_MAX} characters.`);
      return;
    }

    setSending(true);
    setError(null);
    const msgId = createSafeId('msg');
    const path = `applications/${application.id}/messages/${msgId}`;
    const senderName = (
      viewerRole === 'recruiter'
        ? currentUser.displayName || `${application.company} Recruiter`
        : application.candidateName || currentUser.displayName || 'Candidate'
    ).slice(0, BLUEPRINT_LIMITS.SENDER_NAME_MAX);

    try {
      await setDoc(doc(db, 'applications', application.id, 'messages', msgId), {
        applicationId: application.id,
        jobId: application.jobId,
        recruiterId: application.recruiterId,
        applicantId: application.applicantId,
        senderId: currentUser.uid,
        senderRole: viewerRole,
        senderName,
        body: trimmed,
        createdAt: serverTimestamp(),
      });
      setDraft('');
    } catch (err) {
      setError('Failed to send message. Please try again.');
      try {
        handleFirestoreError(err, OperationType.CREATE, path);
      } catch {
        // logged by handleFirestoreError
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="mt-4 pt-4 border-t border-[#0B0B0B]"
    >
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-xs font-extrabold uppercase tracking-tight text-[#0B0B0B]">
          Direct Message Thread
        </h4>
        <span className="text-xs text-neutral-600 font-mono tabular-nums font-semibold">
          {messages.length} {messages.length === 1 ? 'message' : 'messages'}
        </span>
      </div>

      <div className="bg-[#F4F4F0] border border-[#0B0B0B] rounded-xl p-3.5 max-h-64 overflow-y-auto space-y-3">
        {loading ? (
          <div className="space-y-2 py-2">
            <div className="h-10 bg-neutral-200 rounded-lg animate-pulse w-3/4" />
            <div className="h-10 bg-neutral-200 rounded-lg animate-pulse w-2/3 ml-auto" />
          </div>
        ) : messages.length === 0 ? (
          <p className="text-xs text-neutral-600 py-4 text-center">
            {viewerRole === 'recruiter'
              ? 'No messages yet. Send interview notes or follow-up questions directly to the candidate.'
              : 'No messages yet. Replies from the hiring team will appear here and you can respond directly.'}
          </p>
        ) : (
          messages.map((msg) => {
            const isOwnSide = msg.senderRole === viewerRole;
            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18 }}
                className={`flex flex-col ${isOwnSide ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-1.5 text-[11px] text-neutral-600 mb-1">
                  <span className="font-bold text-[#0B0B0B]">{msg.senderName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{msg.senderRole === 'recruiter' ? 'Recruiter' : 'Candidate'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{formatTimestamp(msg.createdAt)}</span>
                </div>
                <div
                  className={`max-w-[85%] rounded-xl px-3.5 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words border border-[#0B0B0B] ${
                    isOwnSide
                      ? 'bg-[#0B0B0B] text-[#F5DF19] font-medium'
                      : 'bg-white text-[#0B0B0B]'
                  }`}
                >
                  {msg.body}
                </div>
              </motion.div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <p className="mt-2 text-xs font-semibold text-rose-700" role="alert">
          {error}
        </p>
      )}

      <form onSubmit={handleSend} className="mt-3 flex items-center gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={BLUEPRINT_LIMITS.MESSAGE_BODY_MAX}
          placeholder={
            viewerRole === 'recruiter'
              ? 'Send interview notes or a follow-up question...'
              : 'Write a reply to the recruiter...'
          }
          className="flex-1 min-w-0 px-3.5 py-2 text-sm bg-white border border-[#0B0B0B] rounded-full text-[#0B0B0B] placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-[#0B0B0B]/20"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className="btn-brutal-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          {sending ? 'Sending...' : 'Send'}
        </button>
      </form>
    </motion.div>
  );
}
