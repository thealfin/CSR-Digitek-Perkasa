import type { NotifierPort, SubmissionNotificationEvent } from '../../domain/ports/CsrPorts'

/**
 * Dependency Inversion Adapter implementing NotifierPort.
 * Logs status transitions cleanly in development/demo mode (replaceable with Email/WA Gateway).
 */
export class LogNotifierAdapter implements NotifierPort {
  private readonly sent: SubmissionNotificationEvent[] = []

  constructor(private readonly silent = false) {}

  async notifySubmissionStatusChanged(event: SubmissionNotificationEvent): Promise<void> {
    this.sent.push(event)
    if (!this.silent) {
      console.info(
        `[CSR-NOTIFY] ${event.submissionCode} (${event.fromStatus ?? 'NEW'} -> ${event.toStatus}) ` +
          `to ${event.recipientName} <${event.recipientEmail} | ${event.recipientPhone}>` +
          (event.note ? ` — "${event.note}"` : ''),
      )
    }
  }

  getSentNotifications(): SubmissionNotificationEvent[] {
    return [...this.sent]
  }
}
