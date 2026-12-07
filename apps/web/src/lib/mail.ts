// Email lives in packages/mail, shared with the worker (B-39). Its token and sender come from the instance settings.
import { setting } from '@browse-local/db';
import { useMailSettings } from '@browse-local/mail';

useMailSettings(setting);
export { sendMail, sendMailWith, testOutbox, type Mail } from '@browse-local/mail';
