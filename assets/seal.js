// The encryption of the page is the one of the app: the same 96 bytes, closed with crypto_box
// (X25519, XSalsa20, Poly1305) in a block of 136 bytes. The layout is in protocol/README.md of the app.
(() => {
  "use strict";
  const { data, people, state, clock, go, figureName, on } = window.lanternkin;
  const words = data.text.privacy;
  const nacl = window.nacl;
  const $ = (id) => document.getElementById(id);

  // Two phones, new at every visit.
  const phone = () => ({ id: nacl.randomBytes(16), keys: nacl.box.keyPair() });
  const [you, nora] = [phone(), phone()];
  const hex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
  const short = (id) => hex(id.slice(0, 4)).join("");
  let counter = 0;

  /** From the drawing to the open sea south of Ponza: one unit is a little more than a metre. */
  const coordinates = ([x, y]) => [40.03 - y * 1.08e-5, 12.01 + x * 1.41e-5];

  function write() {
    const person = people.you;
    const bytes = new Uint8Array(96), view = new DataView(bytes.buffer);
    const now = Date.now();
    counter = Math.max(counter + 1, now);
    const [latitude, longitude] = coordinates(person.at);
    bytes.set([1, 1, person.isMoving ? 1 : 0, person.battery]);
    bytes.set(you.id, 4);
    bytes.set(nora.id, 20);
    view.setBigInt64(36, BigInt(counter));
    view.setBigInt64(44, BigInt(Math.floor(person.time / 1000)));
    view.setBigInt64(52, BigInt(Math.floor(now / 1000)));
    view.setInt32(60, Math.round(latitude * 1e7));
    view.setInt32(64, Math.round(longitude * 1e7));
    view.setUint32(68, person.accuracy);
    bytes[72] = data.figures.findIndex((figure) => figure.id === person.figure) + 1;
    return bytes;
  }

  function seal(message) {
    const nonce = nacl.randomBytes(24);
    const closed = nacl.box(message, nonce, nora.keys.publicKey, you.keys.secretKey);
    const block = new Uint8Array(nonce.length + closed.length);
    block.set(nonce);
    block.set(closed, nonce.length);
    return block;
  }
  const open = (block) => nacl.box.open(block.slice(24), block.slice(0, 24), you.keys.publicKey, nora.keys.secretKey);

  /** What the 96 bytes say, read from the bytes themselves. */
  function read(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset);
    const f = words.fields;
    const degrees = (at) => (view.getInt32(at) / 1e7).toFixed(5);
    return [
      [f.place, `${degrees(60)}, ${degrees(64)}`],
      [f.time, clock(new Date(Number(view.getBigInt64(44)) * 1000))],
      [f.accuracy, `${view.getUint32(68)} m`],
      [f.battery, `${bytes[3]}%`],
      [f.state, bytes[2] ? data.text.demo.moving : data.text.demo.still],
      [f.figure, figureName(data.figures[bytes[72] - 1].id)],
    ];
  }

  const table = (rows) => `<dl>${rows.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join("")}</dl>`;
  const size = (count) => words.bytes.replace("{count}", count);

  function show() {
    const box = $("box");
    if (state.pausedAt) {
      const since = `${words.pausedSince} ${clock(state.pausedAt)}`;
      $("plain").innerHTML = `<p>${data.text.demo.paused}.</p>`;
      box.innerHTML = `<p class="empty">${words.empty}</p><p class="known">${short(you.id)} ${since}</p>`;
      $("opened").innerHTML = `<p>${words.nothing}</p>`;
      $("seal").classList.add("is-paused");
      return;
    }
    const message = write(), block = seal(message);
    $("seal").classList.remove("is-paused");
    $("plain").innerHTML = table(read(message)) + `<p class="known">${size(message.length)}</p>`;
    box.innerHTML = `<p class="block" aria-label="${size(block.length)}">${hex(block).map((byte) => `<span>${byte}</span>`).join("")}</p>`
      + `<p class="known">${words.from} ${short(you.id)} ${words.to} ${short(nora.id)}, ${words.received} ${clock(new Date())}, ${size(block.length)}</p>`;
    $("opened").innerHTML = table(read(open(block))) + `<p class="known">${words.opened}</p>`;
  }

  on((what) => {
    if (what === "figure" || what === "position" || what === "pause") show();
    $("send").disabled = Boolean(state.pausedAt);
  });
  $("send").addEventListener("click", go);
  show();
})();
