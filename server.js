require('dotenv').config();
const express = require('express');
const session = require('express-session');
const { Client, GatewayIntentBits, PermissionFlagsBits, ChannelType } = require('discord.js');

const required = ['DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET', 'DISCORD_BOT_TOKEN', 'DISCORD_REDIRECT_URI', 'SESSION_SECRET'];
const missing = required.filter(k => !process.env[k]);
if (missing.length) {
  console.error(`Missing environment variables: ${missing.join(', ')}`);
  process.exit(1);
}

const app = express();
const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const PORT = Number(process.env.PORT || 3000);
app.use(express.json({ limit: '200kb' }));
app.use(session({
  name: 'room-translator.sid',
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 1000 * 60 * 60 * 8 }
}));
app.use(express.static('public'));

const translation = {
  general: 'عام', 'general-chat': 'عام', chat: 'شات', 'text-chat': 'شات كتابي', announcements: 'الإعلانات', announcement: 'إعلان', rules: 'القوانين', welcome: 'الترحيب', introductions: 'التعارف', introduce: 'التعارف', gaming: 'الألعاب', games: 'الألعاب', game: 'لعبة', media: 'الوسائط', photos: 'الصور', pictures: 'الصور', videos: 'الفيديوهات', memes: 'الميمز', clips: 'المقاطع', music: 'الموسيقى', bots: 'البوتات', bot: 'بوتات', commands: 'الأوامر', support: 'الدعم', help: 'المساعدة', tickets: 'التذاكر', suggestions: 'الاقتراحات', feedback: 'الآراء', staff: 'الإدارة', 'staff-room': 'الإدارة', admin: 'الإدارة', admins: 'الإدارة', moderators: 'المشرفين', mod: 'الإشراف', logs: 'السجلات', audit: 'السجل', updates: 'التحديثات', news: 'الأخبار', events: 'الفعاليات', polls: 'التصويت', market: 'السوق', shop: 'المتجر', roles: 'الرتب', partners: 'الشركاء', applications: 'التقديمات', apply: 'التقديم', archive: 'الأرشيف', off-topic: 'مواضيع عامة', random: 'منوعات', lounge: 'استراحة', afk: 'بعيد عن الجهاز', voice: 'صوتي', 'voice-chat': 'شات صوتي', 'voice-1': 'صوتي 1', 'voice-2': 'صوتي 2', 'voice-3': 'صوتي 3', 'waiting-room': 'الانتظار', waiting: 'الانتظار', private: 'خاص', public: 'عام', stage: 'منصة', meeting: 'اجتماع', gaming-voice: 'صوتي الألعاب', 'staff-chat': 'شات الإدارة', 'staff-voice': 'صوتي الإدارة'
};

function normalizeName(name) {
  return String(name || '').trim().toLowerCase().replace(/[\s_]+/g, '-').replace(/-+/g, '-');
}
function translateName(name) {
  const raw = String(name || '').trim();
  const normalized = normalizeName(raw);
  if (!normalized) return raw;
  if (translation[normalized]) return `・${translation[normalized]}`;
  const pieces = normalized.split('-');
  const mapped = pieces.map(p => translation[p] || p);
  const hasArabic = mapped.some(p => /[\u0600-\u06FF]/.test(p));
  if (!hasArabic) return raw; // unknown words are left for manual editing, never guessed
  const suffix = pieces.length > 1 && /^\d+$/.test(pieces[pieces.length - 1]) ? ` ${pieces[pieces.length - 1]}` : '';
  return `・${mapped.join(' ')}${suffix}`.slice(0, 100);
}
function requireAuth(req, res, next) {
  if (!req.session.accessToken || !req.session.user) return res.status(401).json({ error: 'سجّل دخولك أولاً' });
  next();
}
async function discordApi(path, token) {
  const r = await fetch(`https://discord.com/api/v10${path}`, { headers: { Authorization: `Bearer ${token}` } });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.message || `Discord API error ${r.status}`);
  return data;
}

app.get('/api/config', (req, res) => res.json({ loggedIn: !!req.session.user, user: req.session.user || null }));
app.get('/auth/discord', (req, res) => {
  const params = new URLSearchParams({ client_id: process.env.DISCORD_CLIENT_ID, redirect_uri: process.env.DISCORD_REDIRECT_URI, response_type: 'code', scope: 'identify guilds' });
  res.redirect(`https://discord.com/oauth2/authorize?${params}`);
});
app.get('/auth/discord/callback', async (req, res) => {
  try {
    if (!req.query.code) return res.redirect('/?error=login');
    const body = new URLSearchParams({ client_id: process.env.DISCORD_CLIENT_ID, client_secret: process.env.DISCORD_CLIENT_SECRET, grant_type: 'authorization_code', code: String(req.query.code), redirect_uri: process.env.DISCORD_REDIRECT_URI });
    const tokenRes = await fetch('https://discord.com/api/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
    const token = await tokenRes.json();
    if (!tokenRes.ok) throw new Error(token.error_description || 'OAuth failed');
    const user = await discordApi('/users/@me', token.access_token);
    req.session.accessToken = token.access_token;
    req.session.user = { id: user.id, username: user.global_name || user.username, avatar: user.avatar };
    res.redirect('/');
  } catch (e) { console.error(e); res.redirect('/?error=login'); }
});
app.post('/auth/logout', (req, res) => req.session.destroy(() => res.json({ ok: true })));

app.get('/api/guilds', requireAuth, async (req, res) => {
  try {
    const [guilds, botGuildIds] = await Promise.all([discordApi('/users/@me/guilds', req.session.accessToken), Promise.resolve(new Set(client.guilds.cache.keys()))]);
    const manageable = guilds.filter(g => botGuildIds.has(g.id) && ((BigInt(g.permissions) & PermissionFlagsBits.ManageChannels) === PermissionFlagsBits.ManageChannels));
    res.json(manageable.map(g => ({ id: g.id, name: g.name, icon: g.icon })));
  } catch (e) { res.status(400).json({ error: 'تعذر جلب السيرفرات: ' + e.message }); }
});
app.get('/api/guilds/:id/channels', requireAuth, async (req, res) => {
  try {
    const guild = await client.guilds.fetch(req.params.id);
    const member = await guild.members.fetch(req.session.user.id).catch(() => null);
    if (!member || !member.permissions.has(PermissionFlagsBits.ManageChannels)) return res.status(403).json({ error: 'تحتاج صلاحية إدارة القنوات في هذا السيرفر' });
    const me = await guild.members.fetchMe();
    if (!me.permissions.has(PermissionFlagsBits.ManageChannels)) return res.status(403).json({ error: 'البوت يحتاج صلاحية إدارة القنوات' });
    const channels = await guild.channels.fetch();
    const result = [...channels.values()].filter(c => c && [ChannelType.GuildText, ChannelType.GuildVoice, ChannelType.GuildAnnouncement, ChannelType.GuildForum, ChannelType.GuildStageVoice].includes(c.type)).map(c => ({ id: c.id, name: c.name, type: c.type, kind: [ChannelType.GuildVoice, ChannelType.GuildStageVoice].includes(c.type) ? 'voice' : 'text', suggested: translateName(c.name) }));
    res.json(result);
  } catch (e) { console.error(e); res.status(400).json({ error: 'تعذر جلب الرومات: ' + e.message }); }
});
app.post('/api/guilds/:id/translate', requireAuth, async (req, res) => {
  const changes = Array.isArray(req.body.changes) ? req.body.changes : [];
  if (!changes.length || changes.length > 100) return res.status(400).json({ error: 'حدد روم واحد على الأقل (وبحد أقصى 100)' });
  try {
    const guild = await client.guilds.fetch(req.params.id);
    const member = await guild.members.fetch(req.session.user.id).catch(() => null);
    const me = await guild.members.fetchMe();
    if (!member || !member.permissions.has(PermissionFlagsBits.ManageChannels) || !me.permissions.has(PermissionFlagsBits.ManageChannels)) return res.status(403).json({ error: 'صلاحية إدارة القنوات غير متوفرة' });
    const results = [];
    for (const item of changes) {
      if (!item || typeof item.id !== 'string' || typeof item.name !== 'string') continue;
      const newName = item.name.trim();
      if (!newName || newName.length > 100) { results.push({ id: item.id, ok: false, error: 'الاسم لازم يكون من 1 إلى 100 حرف' }); continue; }
      const channel = await guild.channels.fetch(item.id).catch(() => null);
      if (!channel || ![ChannelType.GuildText, ChannelType.GuildVoice, ChannelType.GuildAnnouncement, ChannelType.GuildForum, ChannelType.GuildStageVoice].includes(channel.type)) { results.push({ id: item.id, ok: false, error: 'الروم غير موجود' }); continue; }
      try { await channel.setName(newName, 'Room Translator: user-approved channel translation'); results.push({ id: item.id, ok: true, name: newName }); }
      catch (e) { results.push({ id: item.id, ok: false, error: e.message }); }
    }
    res.json({ results, success: results.filter(x => x.ok).length, failed: results.filter(x => !x.ok).length });
  } catch (e) { console.error(e); res.status(400).json({ error: e.message }); }
});

client.once('ready', () => console.log(`Room Translator bot ready as ${client.user.tag}`));
client.login(process.env.DISCORD_BOT_TOKEN).catch(err => { console.error('Bot login failed:', err.message); process.exit(1); });
app.listen(PORT, () => console.log(`Room Translator dashboard listening on port ${PORT}`));
