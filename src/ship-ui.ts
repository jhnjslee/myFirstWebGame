import { sailors } from './game/characters';
import { createSailorSheet, sailorFrame } from './game/pixel-art';
import { deck, moveOnShip, nearbyStation, roomAt, rooms, routeToRoom, shipSize, shipStart, shipWalls, type Destination } from './game/ship';
import type { Point } from './game/stages';

function drawBackdrop() {
  const canvas = document.createElement('canvas');
  canvas.width = shipSize.width;
  canvas.height = shipSize.height;
  const ctx = canvas.getContext('2d')!;
  const sea = ctx.createLinearGradient(0, 0, 0, canvas.height);
  sea.addColorStop(0, '#1b4144');
  sea.addColorStop(1, '#0d222b');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let row = 0; row < 30; row++) {
    for (let column = 0; column < 11; column++) {
      const x = column * 66 + (row * 37 + column * 7) % 58;
      const y = row * 21 + (column * 13) % 14;
      ctx.fillStyle = (row + column) % 4 === 0 ? '#71948b47' : '#65918c24';
      ctx.fillRect(x, y, 10 + (row * 9 + column * 3) % 26, 2);
    }
  }

  ctx.beginPath();
  ctx.moveTo(340, 21);
  ctx.quadraticCurveTo(510, 51, 557, 111);
  ctx.lineTo(557, 452);
  ctx.quadraticCurveTo(557, 530, 484, 550);
  ctx.lineTo(196, 550);
  ctx.quadraticCurveTo(123, 530, 123, 452);
  ctx.lineTo(123, 111);
  ctx.quadraticCurveTo(170, 51, 340, 21);
  ctx.closePath();
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#102329';
  ctx.stroke();
  ctx.fillStyle = '#33251c';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#b18456';
  ctx.stroke();
  ctx.save();
  ctx.clip();
  for (let y = 26; y < 550; y += 13) {
    ctx.fillStyle = y % 3 === 0 ? '#684931' : y % 2 === 0 ? '#573b2a' : '#60452f';
    ctx.fillRect(120, y, 440, 12);
    ctx.fillStyle = '#ad845553';
    for (let x = 126 + y % 61; x < 556; x += 76) ctx.fillRect(x, y, 1, 12);
  }
  ctx.restore();

  ctx.fillStyle = '#351f20';
  ctx.fillRect(306, 53, 68, 46);
  ctx.strokeStyle = '#b78557';
  ctx.lineWidth = 2;
  ctx.strokeRect(306, 53, 68, 46);
  ctx.fillStyle = '#da9d74';
  ctx.font = '24px serif';
  ctx.textAlign = 'center';
  ctx.fillText('✦', 340, 84);
  ctx.strokeStyle = '#38291e';
  ctx.lineWidth = 5;
  ctx.strokeRect(deck.x, deck.y, deck.width, deck.height);
  ctx.fillStyle = '#a0775255';
  ctx.fillRect(319, deck.y, 42, deck.height);
  for (const room of rooms) {
    ctx.fillStyle = room.color;
    ctx.fillRect(room.x, room.y, room.width, room.height);
    ctx.fillStyle = '#22192365';
    ctx.fillRect(room.x + 19, room.y + 29, room.width - 38, room.height - 41);
    ctx.strokeStyle = '#d0aa6b58';
    ctx.lineWidth = 1;
    ctx.strokeRect(room.x + 19, room.y + 29, room.width - 38, room.height - 41);
    ctx.fillStyle = '#f6dfb4';
    ctx.font = 'bold 22px system-ui';
    ctx.fillText(room.label, room.station.x, room.y + 23);
    ctx.fillStyle = '#e6c79a';
    ctx.font = '17px system-ui';
    ctx.fillText(room.action, room.station.x, room.y + 94);
    ctx.fillStyle = '#d2a76f';
    ctx.beginPath();
    ctx.moveTo(room.station.x, room.station.y - 7);
    ctx.lineTo(room.station.x + 7, room.station.y);
    ctx.lineTo(room.station.x, room.station.y + 7);
    ctx.lineTo(room.station.x - 7, room.station.y);
    ctx.fill();
  }
  for (const wall of shipWalls) {
    ctx.fillStyle = '#37241e';
    ctx.fillRect(wall.x, wall.y, wall.width, wall.height);
    ctx.fillStyle = '#a4774f';
    ctx.fillRect(wall.x, wall.y, wall.width > 6 ? wall.width : 2, wall.height > 6 ? wall.height : 2);
  }
  return canvas;
}

export function mountShip(canvas: HTMLCanvasElement, interactButton: HTMLButtonElement, keyboardInput: () => Point, choose: (destination: Destination) => void) {
  const ctx = canvas.getContext('2d')!;
  const backdrop = drawBackdrop();
  const sailor = createSailorSheet(sailors[0]);
  const player = { ...shipStart };
  let frame = 0;
  let last = 0;
  let facing = 1;
  let walking = false;
  let route: Point[] = [];
  let pointer: { id: number; x: number; y: number; dx: number; dy: number; dragged: boolean } | undefined;
  const interact = () => {
    const room = nearbyStation(player);
    if (room) choose(room.destination);
  };
  interactButton.addEventListener('click', interact);

  function draw(time: number) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(backdrop, 0, 0);
    const room = nearbyStation(player);
    if (room) {
      ctx.beginPath();
      ctx.arc(room.station.x, room.station.y, 17, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffd894';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(Math.round(player.x), Math.round(player.y));
    ctx.scale(facing, 1);
    const step = walking ? Math.floor(time / 100) % 3 : 0;
    ctx.drawImage(sailor, step * sailorFrame.width, 0, sailorFrame.width, sailorFrame.height,
      -sailorFrame.width / 2, -sailorFrame.height + 10, sailorFrame.width, sailorFrame.height);
    ctx.restore();
    const label = room ? `${room.action} 열기` : '방 안의 표식으로 이동';
    if (interactButton.textContent !== label) interactButton.textContent = label;
    interactButton.disabled = !room;
  }

  function resetInput() {
    if (pointer && canvas.hasPointerCapture(pointer.id)) canvas.releasePointerCapture(pointer.id);
    pointer = undefined;
    route = [];
  }

  function tick(time: number) {
    const before = { ...player };
    const keyboard = keyboardInput();
    let input = pointer?.dragged ? { x: pointer.dx, y: pointer.dy } : keyboard;
    if (input.x || input.y) route = [];
    else if (route.length) {
      const next = route[0];
      const dx = next.x - player.x;
      const dy = next.y - player.y;
      if (Math.hypot(dx, dy) <= 4) route.shift();
      else input = { x: dx / Math.max(9, Math.hypot(dx, dy)), y: dy / Math.max(9, Math.hypot(dx, dy)) };
    }
    if (input.x) facing = input.x < 0 ? -1 : 1;
    moveOnShip(player, input, last ? (time - last) / 1000 : 0);
    const moving = player.x !== before.x || player.y !== before.y;
    if (moving || moving !== walking) {
      walking = moving;
      draw(time);
    }
    last = time;
    frame = requestAnimationFrame(tick);
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || pointer) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0, dragged: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!pointer || event.pointerId !== pointer.id) return;
    pointer.dx = (event.clientX - pointer.x) / 26;
    pointer.dy = (event.clientY - pointer.y) / 26;
    pointer.dragged ||= Math.hypot(pointer.dx, pointer.dy) > .30;
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!pointer || event.pointerId !== pointer.id) return;
    if (!pointer.dragged && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) <= 8) {
      const bounds = canvas.getBoundingClientRect();
      const room = roomAt({ x: (event.clientX - bounds.left) * shipSize.width / bounds.width,
        y: (event.clientY - bounds.top) * shipSize.height / bounds.height });
      if (room) route = routeToRoom(player, room);
    }
    pointer = undefined;
  });
  canvas.addEventListener('lostpointercapture', (event) => {
    if (pointer?.id === event.pointerId) pointer = undefined;
  });

  return {
    show() {
      if (frame) return;
      last = 0;
      walking = false;
      draw(0);
      frame = requestAnimationFrame(tick);
    },
    hide() {
      cancelAnimationFrame(frame);
      frame = 0;
      resetInput();
    },
    resetInput, interact,
  };
}
