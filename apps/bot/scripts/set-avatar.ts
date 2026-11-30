// Sets the bot's profile photo (Bot API setMyProfilePhoto). Run: npm run avatar -w @smp/bot
import fs from 'node:fs';
import path from 'node:path';

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) throw new Error('TELEGRAM_BOT_TOKEN is not set');
const file = path.resolve(import.meta.dirname, '../assets/avatar.jpg');

const fd = new FormData();
fd.append('photo', JSON.stringify({ type: 'static', photo: 'attach://avatar' }));
fd.append('avatar', new Blob([fs.readFileSync(file)], { type: 'image/jpeg' }), 'avatar.jpg');
const res = await fetch(`https://api.telegram.org/bot${token}/setMyProfilePhoto`, { method: 'POST', body: fd });
console.log(res.status, await res.text());
