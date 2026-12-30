import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { FigmaIcon } from '../components/FigmaIcon';
import { useStore } from './StoreContext';
import {
  useLastNonNull,
  usePresenceTransition,
} from '../components/TransitionPrimitives';
import { ApiError } from '../services/api';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

export interface ConfirmDeleteRequest {
  title: string;
  description?: string;
  itemLabel?: string;
  confirmLabel?: string;
  undoDelayMs?: number;
  onOptimisticRemove?: () => void;
  onUndo?: () => void;
  onCommit: () => Promise<void> | void;
}

interface ConfirmDeleteContextValue {
  confirmDelete: (request: ConfirmDeleteRequest) => void;
}

const ConfirmDeleteContext = createContext<ConfirmDeleteContextValue | null>(
  null,
);

export function ConfirmDeleteProvider({ children }: { children: ReactNode }) {
  const { showToast } = useStore();
  const [modalRequest, setModalRequest] = useState<ConfirmDeleteRequest | null>(
    null,
  );
  const activeRequest = useLastNonNull(modalRequest);
  const { shouldRender, isOpen, isClosing } = usePresenceTransition(
    Boolean(modalRequest),
    170,
  );

  useBodyScrollLock(Boolean(modalRequest));

  useEffect(() => {
    if (!modalRequest) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalRequest(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalRequest]);

  const confirmDelete = useCallback((request: ConfirmDeleteRequest) => {
    setModalRequest(request);
  }, []);

  const handleConfirmModal = useCallback(async () => {
    if (!modalRequest) return;
    const req = modalRequest;
    setModalRequest(null);

    const label = req.itemLabel?.trim() || req.title.replace(/\?$/, '');

    try {
      req.onOptimisticRemove?.();
    } catch {
    }

    try {
      await req.onCommit();
    } catch (err) {
      try {
        req.onUndo?.();
      } catch {
      }
      showToast(
        err instanceof ApiError
          ? err.message
          : `Unable to delete "${label}".`,
      );
    }
  }, [modalRequest, showToast]);

  return (
    <ConfirmDeleteContext.Provider value={{ confirmDelete }}>
      {children}

      {shouldRender &&
        activeRequest &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className={`fixed inset-0 z-[90] flex items-center justify-center overflow-hidden p-4 ${
              isClosing ? 'pointer-events-none' : ''
            }`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="kova-confirm-delete-title"
            data-kova-modal="true"
            data-kova-top-modal="true"
          >
            <div
              role="presentation"
              className={`t-modal-backdrop ${isOpen ? 'is-open' : ''} ${
                isClosing ? 'is-closing' : ''
              } fixed inset-0 bg-black/50 backdrop-blur-[2px] touch-none`}
              onClick={() => setModalRequest(null)}
            />
            <div
              className={`t-modal kova-modal-shell ${isOpen ? 'is-open' : ''} ${
                isClosing ? 'is-closing' : ''
              } relative z-10 w-full max-w-[420px] max-h-[90dvh] bg-white border border-[#ebebeb] rounded-[20px] shadow-2xl overflow-hidden flex flex-col`}
            >
              <div className="kova-modal-header border-b border-[#ebebeb] flex items-start justify-between gap-3 shrink-0 px-5 py-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-full bg-[#ffe2e2] text-[#e40014] flex items-center justify-center shrink-0 mt-0.5">
                    <FigmaIcon name="trash" className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h2
                      id="kova-confirm-delete-title"
                      className="text-[16.5px] font-semibold tracking-[-0.015em] text-[#0a0a0a] leading-[1.3]"
                    >
                      {activeRequest.title}
                    </h2>
                    <p className="text-[13px] text-[#737373] mt-0.5 leading-[1.45]">
                      {activeRequest.description ||
                        'Are you sure you want to delete this item?'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalRequest(null)}
                  aria-label="Close"
                  className="kova-modal-close-btn w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#f7f7f7] hover:bg-[#ebebeb] flex items-center justify-center text-[#525252] hover:text-[#0a0a0a] transition-colors shrink-0 cursor-pointer"
                >
                  <FigmaIcon name="x" className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="kova-modal-footer border-t border-[#ebebeb] px-5 py-3 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalRequest(null)}
                  className="kova-seller-toolbar-btn h-9 px-4 rounded-[10px] bg-white border border-[#ebebeb] text-[13px] font-medium text-[#0a0a0a] hover:bg-[#f7f7f7] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmModal()}
                  className="h-9 inline-flex items-center gap-1.5 bg-[#e5322d] hover:bg-[#c8231e] text-white text-[13px] font-semibold px-4 rounded-[10px] transition-colors cursor-pointer"
                >
                  <FigmaIcon name="trash" className="w-3.5 h-3.5" />
                  <span>{activeRequest.confirmLabel || 'Delete'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </ConfirmDeleteContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useConfirmDelete(): ConfirmDeleteContextValue {
  const ctx = useContext(ConfirmDeleteContext);
  if (!ctx) {
    throw new Error(
      'useConfirmDelete must be used inside <ConfirmDeleteProvider>',
    );
  }
  return ctx;
}
