/* eslint-disable @typescript-eslint/no-var-requires */
/* eslint-disable no-console */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const tar = require('tar');

if (process.env.VERCEL) {
  console.log('Vercel environment detected. Skipping geo setup.');
  process.exit(0);
}

const db = 'GeoLite2-City';

let url = `https://raw.githubusercontent.com/GitSquared/node-geolite2-redist/master/redist/${db}.tar.gz`;

if (process.env.MAXMIND_LICENSE_KEY) {
  url =
    `https://download.maxmind.com/app/geoip_download` +
    `?edition_id=${db}&license_key=${process.env.MAXMIND_LICENSE_KEY}&suffix=tar.gz`;
}

const dest = path.resolve(__dirname, '../geo');

if (!fs.existsSync(dest)) {
  fs.mkdirSync(dest);
}

(async () => {
  const res = await fetch(url);

  if (!res.ok) {
    throw new Error(`Failed to download ${db}: ${res.status} ${res.statusText}`);
  }

  for await (const entry of tar.entries(res.body)) {
    if (entry.path.endsWith('.mmdb')) {
      const filename = path.join(dest, path.basename(entry.path));
      await pipeline(Readable.fromWeb(entry.body), fs.createWriteStream(filename));

      console.log('Saved geo database:', filename);
    }
  }
})();
