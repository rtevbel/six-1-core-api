import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { NotificationEntity } from '../entities/notification.entity';
import { EmailNotificationSender } from './notification-senders.service';

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(),
}));

describe('EmailNotificationSender', () => {
  const sendMail = jest.fn();
  const createTransport = nodemailer.createTransport as jest.Mock;

  const configValues: Record<string, string> = {
    NOTIFICATION_SMTP_HOST: 'mail.example.com',
    NOTIFICATION_SMTP_PORT: '465',
    NOTIFICATION_SMTP_USER: 'smtp-user',
    NOTIFICATION_SMTP_PASSWORD: 'smtp-password',
    NOTIFICATION_SMTP_SECURE: 'true',
    NOTIFICATION_SMTP_TLS_REJECT_UNAUTHORIZED: 'false',
    NOTIFICATION_SMTP_FROM_NAME: 'Notifications',
    NOTIFICATION_SMTP_FROM_EMAIL: 'noreply@example.com',
  };

  const configService = {
    get: jest.fn((key: string) => configValues[key]),
  } as unknown as ConfigService;

  const userService = {
    findOne: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    createTransport.mockReturnValue({ sendMail });
    sendMail.mockResolvedValue({ messageId: '<msg-1@example.com>' });
    userService.findOne.mockResolvedValue({ email: 'user@example.com' });
  });

  it('sends email through the installed nodemailer transport', async () => {
    const sender = new EmailNotificationSender(
      configService,
      userService as never,
    );

    const result = await sender.send({
      userId: 12,
      destinationEmail: 'customer@example.com',
      subject: 'Work ready',
      message: 'Please complete the assigned task.',
    } as NotificationEntity);

    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'mail.example.com',
        port: 465,
        secure: true,
        name: 'mail.example.com',
        auth: { user: 'smtp-user', pass: 'smtp-password' },
        tls: { rejectUnauthorized: false },
      }),
    );
    expect(sendMail).toHaveBeenCalledWith({
      from: 'Notifications <noreply@example.com>',
      to: 'customer@example.com',
      subject: 'Work ready',
      text: 'Please complete the assigned task.',
      html: 'Please complete the assigned task.',
    });
    expect(result).toEqual({
      status: 'sent',
      response: '<msg-1@example.com>',
    });
  });

  it('announces the configured SMTP EHLO hostname', async () => {
    const namedConfig = {
      get: jest.fn((key: string) =>
        key === 'NOTIFICATION_SMTP_NAME' ? 'mail.guoah.com' : configValues[key],
      ),
    } as unknown as ConfigService;
    const sender = new EmailNotificationSender(
      namedConfig,
      userService as never,
    );

    await sender.send({
      userId: 12,
      destinationEmail: 'customer@example.com',
      subject: 'Work ready',
      message: 'Please complete the assigned task.',
    } as NotificationEntity);

    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'mail.guoah.com',
      }),
    );
  });

  it('fails when SMTP host, port, or from email is missing', async () => {
    const incompleteConfig = {
      get: jest.fn((key: string) =>
        key === 'NOTIFICATION_SMTP_HOST' ? undefined : configValues[key],
      ),
    } as unknown as ConfigService;
    const sender = new EmailNotificationSender(
      incompleteConfig,
      userService as never,
    );

    const result = await sender.send({
      userId: 12,
      message: 'Hello',
    } as NotificationEntity);

    expect(createTransport).not.toHaveBeenCalled();
    expect(result.status).toBe('failed');
    expect(result.response).toContain('SMTP configuration missing');
  });
});
