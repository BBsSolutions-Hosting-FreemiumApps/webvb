import { Modal } from './Modal'
import './ConfirmDialog.css'

export interface ConfirmDialogProps {
  open: boolean
  title: string
  message: string
  /** Standaard 'Verwijderen'. */
  confirmLabel?: string
  /** Standaard 'Annuleren'. */
  cancelLabel?: string
  /** Standaard true: de bevestigknop is dan rood. */
  destructive?: boolean
  onConfirm(): void
  onCancel(): void
}

/**
 * Bevestigingsdialoog bovenop {@link Modal}. Bij een destructieve actie krijgt
 * "Annuleren" de beginfocus (per ongeluk Enter drukken verwijdert dan niets),
 * bij een gewone bevestiging de bevestigknop.
 */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Verwijderen',
  cancelLabel = 'Annuleren',
  destructive = true,
  onConfirm,
  onCancel,
}: ConfirmDialogProps): JSX.Element | null {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      size="sm"
      footer={
        <>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onCancel}
            data-autofocus={destructive ? '' : undefined}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={destructive ? 'btn btn-danger' : 'btn btn-primary'}
            onClick={onConfirm}
            data-autofocus={destructive ? undefined : ''}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="confirm-dialog">
        {destructive ? (
          <span className="confirm-dialog__icon" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              focusable="false"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 3.8 2.9 19.2h18.2L12 3.8Z" />
              <path d="M12 9.6v4.2" />
              <path d="M12 16.9h.01" />
            </svg>
          </span>
        ) : null}
        <p className="confirm-dialog__message">{message}</p>
      </div>
    </Modal>
  )
}
