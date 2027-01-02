// The one email the "after" page sends (after.html, "Not now? Email it to yourself").
// The subject says nothing about porn, because it can show on a lock screen; the email itself says it plainly.

export const SUBJECT = 'The link you saved for later';
export const SITE = 'https://untempted.org/';

/* The address as it is kept (trimmed, lower case), or '' when it can't be one. js/after.js checks the same way. */
export function cleanEmail(raw: unknown): string {
  const e = String(raw ?? '').trim().toLowerCase();
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : '';
}

/* Which ad brought the person: the page passes on ?src= (letters, digits, - and _), else "after". */
export function cleanSource(raw: unknown): string {
  const s = String(raw ?? '');
  return /^[a-z0-9_-]{1,32}$/i.test(s) ? s.toLowerCase() : 'after';
}

export function afterEmailText(): string {
  return [
    'You asked us to send this.',
    '',
    'When you’re ready to quit porn, the 30-day plan starts here. It begins with a short, private quiz:',
    SITE,
    '',
    'You got this because this address was typed in at untempted.org. If that wasn’t you, ignore this email.',
    '',
    'Untempted',
  ].join('\n');
}

export function afterEmailHtml(): string {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="dark light"><title>${SUBJECT}</title></head>
<body style="margin:0;padding:0;background:#08080c;">
<div style="display:none;max-height:0;overflow:hidden;">Here’s the page you asked us to send.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#08080c;">
  <tr><td align="center" style="padding:40px 20px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:#e9e9f0;">
      <tr><td style="font-family:Impact,'Arial Narrow Bold',sans-serif;font-size:24px;letter-spacing:.5px;text-transform:uppercase;color:#ffffff;padding-bottom:32px;">Untempted</td></tr>
      <tr><td style="font-size:26px;font-weight:800;line-height:1.25;color:#ffffff;padding-bottom:14px;">You asked us to send this.</td></tr>
      <tr><td style="font-size:17px;line-height:1.55;color:#c9c9d6;padding-bottom:28px;">When you’re ready to quit porn, the 30-day plan starts here. It begins with a short, private quiz.</td></tr>
      <tr><td style="padding-bottom:36px;">
        <a href="${SITE}" style="display:inline-block;padding:16px 28px;border-radius:99px;background:#7b45ee;color:#ffffff;font-size:17px;font-weight:800;text-decoration:none;">Start the 30-day plan</a>
      </td></tr>
      <tr><td style="font-size:13px;line-height:1.5;color:#8a8a9a;border-top:1px solid #222230;padding-top:18px;">You got this because this address was typed in at untempted.org. If that wasn’t you, ignore this email.</td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}
