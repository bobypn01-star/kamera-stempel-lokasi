// Normalisasi nomor/ID tujuan WhatsApp.
// Menerima: "0812-3456-7890", "+62 812 3456 7890", "628123456789",
// JID kontak "628...@s.whatsapp.net", atau JID grup "1203...@g.us".

export function normalizePhone(input) {
  let digits = String(input ?? '').replace(/[^\d]/g, '');
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`; // format lokal Indonesia
  if (digits.length < 8 || digits.length > 15) return null;
  return digits;
}

export function toJid(target) {
  const t = String(target ?? '').trim();
  if (/^[\d-]+@g\.us$/.test(t)) return { jid: t, isGroup: true };
  if (/^\d+@s\.whatsapp\.net$/.test(t)) return { jid: t, isGroup: false };
  const phone = normalizePhone(t);
  if (!phone) return null;
  return { jid: `${phone}@s.whatsapp.net`, isGroup: false };
}
