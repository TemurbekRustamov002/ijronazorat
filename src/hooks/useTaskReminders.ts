import { useCallback, useEffect, useRef, useState } from 'react';
import { Task, TaskPriority } from '../types';
import {
  playInProgressReminderSound,
  playTaskNotificationSound,
} from '../utils/soundAlert';
import { getDeadlineMeta } from '../utils/taskHelpers';

export const UNACCEPTED_REMINDER_MS = 30 * 60 * 1000; // 30 daqiqa
export const IN_PROGRESS_REMINDER_MS = 30 * 60 * 1000; // 30 daqiqa

function getStoredTs(key: string): number {
  try {
    const raw = localStorage.getItem(key);
    const num = raw ? Number(raw) : 0;
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
}

function setStoredTs(key: string, ts: number): void {
  try {
    localStorage.setItem(key, String(ts));
  } catch {
    // Ignore storage errors
  }
}

function sendBrowserNotification(title: string, body: string) {
  if (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted'
  ) {
    try {
      new Notification(title, { body });
    } catch {
      // Ignore notification errors in restricted contexts
    }
  }
}

interface UseTaskRemindersArgs {
  uid: string | null;
  tasksLoading: boolean;
  newTasks: Task[];
  revisionTasks: Task[];
  inProgressTasks: Task[];
  onToast: (message: string) => void;
}

export function useTaskReminders({
  uid,
  tasksLoading,
  newTasks,
  revisionTasks,
  inProgressTasks,
  onToast,
}: UseTaskRemindersArgs) {
  const knownAlertKeysRef = useRef<Set<string>>(new Set());
  const initialSnapshotDoneRef = useRef(false);

  const [nextUnacceptedInMin, setNextUnacceptedInMin] = useState<number>(30);
  const [nextInProgressInMin, setNextInProgressInMin] = useState<number>(30);

  const getHighestPriority = (list: Task[]): TaskPriority =>
    list.some((t) => t.priority === 'high')
      ? 'high'
      : list.some((t) => t.priority === 'medium')
      ? 'medium'
      : 'low';

  const triggerUnacceptedSignal = useCallback(
    (tasksToSignal: Task[], force = false, reason: 'initial' | 'interval' | 'manual' = 'interval') => {
      if (!uid || tasksToSignal.length === 0) return;
      const topPriority = getHighestPriority(tasksToSignal);
      playTaskNotificationSound(topPriority, force);

      const now = Date.now();
      setStoredTs(`ijro_last_unaccepted_signal_${uid}`, now);
      setNextUnacceptedInMin(30);

      if (reason === 'interval') {
        onToast(
          `Signal (har 30 daqiqada): Sizda ${tasksToSignal.length} ta qabul qilinmagan topshiriq bor — «Qabul qildim» tugmasini bosing!`
        );
        sendBrowserNotification(
          `IjroNazorat — ${tasksToSignal.length} ta qabul qilinmagan topshiriq!`,
          `"${tasksToSignal[0].title}" hali ijroga qabul qilinmagan.`
        );
      }
    },
    [uid, onToast]
  );

  const triggerInProgressReminder = useCallback(
    (tasksToRemind: Task[], force = false, delayMs = 0) => {
      if (!uid || tasksToRemind.length === 0) return;
      const hasUrgent = tasksToRemind.some((t) => {
        const st = getDeadlineMeta(t).state;
        return st === 'overdue' || st === 'today';
      });

      const run = () => {
        playInProgressReminderSound(hasUrgent, force);
        onToast(
          hasUrgent
            ? `Eslatma: Jarayonda ${tasksToRemind.length} ta topshiriq bor (muddati yaqin/o'tgan) — bajarib natijani topshiring!`
            : `Eslatma: Jarayonda ${tasksToRemind.length} ta topshiriq mavjud — natijani tayyorlab topshiring!`
        );
        sendBrowserNotification(
          `IjroNazorat — Jarayondagi topshiriqlarni topshiring`,
          `${tasksToRemind.length} ta topshiriq ijro jarayonida. Natijani yuborishni unutmang.`
        );
      };

      const now = Date.now();
      setStoredTs(`ijro_last_inprogress_signal_${uid}`, now);
      setNextInProgressInMin(30);

      if (delayMs > 0) {
        setTimeout(run, delayMs);
      } else {
        run();
      }
    },
    [uid, onToast]
  );

  // Reset refs when user signs out
  useEffect(() => {
    if (!uid) {
      knownAlertKeysRef.current.clear();
      initialSnapshotDoneRef.current = false;
    }
  }, [uid]);

  // 1. Immediate sound/notification on arrival & initial load
  useEffect(() => {
    if (!uid || tasksLoading) return;

    const activeAlerts = [...newTasks, ...revisionTasks];
    const currentKeys = new Set(
      activeAlerts.map((t) => `${t.id}:${t.status}:${t.revisionCount}`)
    );

    if (!initialSnapshotDoneRef.current) {
      knownAlertKeysRef.current = currentKeys;
      initialSnapshotDoneRef.current = true;

      const now = Date.now();
      const unacceptedKey = `ijro_last_unaccepted_signal_${uid}`;
      const inProgressKey = `ijro_last_inprogress_signal_${uid}`;

      if (newTasks.length > 0) {
        const lastUnaccepted = getStoredTs(unacceptedKey);
        if (!lastUnaccepted || now - lastUnaccepted >= UNACCEPTED_REMINDER_MS) {
          triggerUnacceptedSignal(newTasks, false, 'initial');
        }
      }

      if (inProgressTasks.length > 0) {
        const lastInProg = getStoredTs(inProgressKey);
        if (!lastInProg || now - lastInProg >= IN_PROGRESS_REMINDER_MS) {
          triggerInProgressReminder(inProgressTasks, false, newTasks.length > 0 ? 2200 : 0);
        }
      }
    } else {
      const newlyArrived = activeAlerts.filter(
        (t) => !knownAlertKeysRef.current.has(`${t.id}:${t.status}:${t.revisionCount}`)
      );

      if (newlyArrived.length > 0) {
        const highestPriority = getHighestPriority(newlyArrived);
        playTaskNotificationSound(highestPriority);
        if (newlyArrived.some((t) => t.status === 'new')) {
          setStoredTs(`ijro_last_unaccepted_signal_${uid}`, Date.now());
          setNextUnacceptedInMin(30);
        }

        const latest = newlyArrived[0];
        const prefix =
          latest.status === 'revision_requested'
            ? 'Kamchilik bilan qaytarildi'
            : 'Yangi topshiriq keldi';
        onToast(`${prefix}: "${latest.title}"`);
        sendBrowserNotification(
          `IjroNazorat — ${prefix}!`,
          `${latest.title} (${latest.assignerName} tomonidan)`
        );
      }

      knownAlertKeysRef.current = currentKeys;
    }

    const urgentCount = newTasks.length + revisionTasks.length;
    if (urgentCount > 0) {
      document.title = `(${urgentCount}) Yangi topshiriq — IjroNazorat`;
    } else if (inProgressTasks.length > 0) {
      document.title = `(${inProgressTasks.length}) Jarayonda — IjroNazorat`;
    } else {
      document.title = 'IjroNazorat — Tashkilot topshiriqlarini boshqarish tizimi';
    }
  }, [uid, tasksLoading, newTasks, revisionTasks, inProgressTasks, onToast, triggerUnacceptedSignal, triggerInProgressReminder]);

  // 2. Recurring 30-minute signal scheduler (0 Firestore reads)
  useEffect(() => {
    if (!uid || tasksLoading) return;

    const evaluateTimers = () => {
      const now = Date.now();
      let unacceptedFired = false;

      if (newTasks.length > 0) {
        const unacceptedKey = `ijro_last_unaccepted_signal_${uid}`;
        const lastTs = getStoredTs(unacceptedKey) || now;
        if (!getStoredTs(unacceptedKey)) setStoredTs(unacceptedKey, now);

        const elapsed = now - lastTs;
        if (elapsed >= UNACCEPTED_REMINDER_MS) {
          triggerUnacceptedSignal(newTasks, false, 'interval');
          unacceptedFired = true;
        } else {
          setNextUnacceptedInMin(
            Math.max(1, Math.ceil((UNACCEPTED_REMINDER_MS - elapsed) / 60000))
          );
        }
      }

      if (inProgressTasks.length > 0) {
        const inProgKey = `ijro_last_inprogress_signal_${uid}`;
        const lastTs = getStoredTs(inProgKey) || now;
        if (!getStoredTs(inProgKey)) setStoredTs(inProgKey, now);

        const elapsed = now - lastTs;
        if (elapsed >= IN_PROGRESS_REMINDER_MS) {
          triggerInProgressReminder(
            inProgressTasks,
            false,
            unacceptedFired ? 2500 : 0
          );
        } else {
          setNextInProgressInMin(
            Math.max(1, Math.ceil((IN_PROGRESS_REMINDER_MS - elapsed) / 60000))
          );
        }
      }
    };

    evaluateTimers();
    const intervalId = window.setInterval(evaluateTimers, 15_000);
    return () => window.clearInterval(intervalId);
  }, [uid, tasksLoading, newTasks, inProgressTasks, triggerUnacceptedSignal, triggerInProgressReminder]);

  return {
    nextUnacceptedInMin,
    nextInProgressInMin,
    testUnacceptedSignal: () => triggerUnacceptedSignal(newTasks, true, 'manual'),
    testInProgressSignal: () => triggerInProgressReminder(inProgressTasks, true, 0),
  };
}
