if (!window.__breakoutInjected) {
  window.__breakoutInjected = true;

  // Robustly select all colored event blocks (all colors, all types)
  function getEventRects() {
    const candidates = Array.from(document.querySelectorAll('[role="main"] [tabindex="0"], [role="main"] [data-eventchip]'));
    const rects = [];
    const seen = new Set();
    for (const el of candidates) {
      let curr = el;
      let found = false;
      while (curr && curr !== document.body) {
        const style = window.getComputedStyle(curr);
        const bg = style.backgroundColor;
        if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") {
          // Exclude near-whites
          const rgb = bg.match(/\d+/g);
          if (rgb && rgb.length === 3) {
            const [r, g, b] = rgb.map(Number);
            if (r < 220 || g < 220 || b < 220) {
              if (!seen.has(curr)) {
                const rect = curr.getBoundingClientRect();
                rects.push({
                  el: curr,
                  x: rect.left,
                  y: rect.top,
                  w: rect.width,
                  h: rect.height,
                  color: bg,
                  text: curr.innerText
                });
                seen.add(curr);
              }
              found = true;
              break;
            }
          }
        }
        curr = curr.parentElement;
      }
      // fallback (shouldn't happen)
      if (!found) {
        const rect = el.getBoundingClientRect();
        rects.push({
          el,
          x: rect.left,
          y: rect.top,
          w: rect.width,
          h: rect.height,
          color: "rgba(67,160,71,1)",
          text: el.innerText
        });
      }
    }
    // Only blocks of reasonable size
    return rects.filter(b => b.w > 30 && b.h > 20);
  }

  let started = false, win = false, score = 0, popAnimations = [];
  let bricks = [], ball, paddle, canvas, calculatorDiv;

  function initialBall() {
    // Fast ball
    return { x: window.innerWidth / 2, y: window.innerHeight - 60, dx: 10, dy: -10, r: 12 };
  }

  function createGameUI() {
    canvas = document.createElement('canvas');
    Object.assign(canvas.style, {
      position: 'fixed', left: 0, top: 0, width: '100vw', height: '100vh',
      zIndex: 999999, pointerEvents: 'none'
    });
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    document.body.appendChild(canvas);

    calculatorDiv = document.createElement('div');
    Object.assign(calculatorDiv.style, {
      position: 'fixed', top: '20px', right: '40px', zIndex: 1000002,
      background: '#fff', color: '#222', fontWeight: 'bold',
      fontSize: '18px', padding: '10px 22px', borderRadius: '7px',
      boxShadow: '0 2px 12px rgba(0,0,0,0.13)', pointerEvents: 'auto'
    });
    calculatorDiv.innerText = 'Score: 0';
    document.body.appendChild(calculatorDiv);
  }

  function removeGameUI() {
    if (canvas) canvas.remove();
    if (calculatorDiv) calculatorDiv.remove();
    if (window.__breakoutInfoDiv) window.__breakoutInfoDiv.remove();
  }

  function tryStartGame() {
    if (!started) {
      bricks = getEventRects();  // Fetch bricks now, when starting
      if (bricks.length === 0) {
        alert("No calendar events found! Make sure events are visible.");
        return;
      }
      started = true;
      createGameUI();
      ball = initialBall();
      paddle = {
        w: 120,
        h: 18,
        x: (window.innerWidth - 120) / 2,
        y: window.innerHeight - 35,
        speed: 13,
        movingLeft: false,
        movingRight: false
      };
      gameLoop();
    }
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { if (started) paddle.movingLeft = true; tryStartGame(); }
    if (e.key === 'ArrowRight') { if (started) paddle.movingRight = true; tryStartGame(); }
    if (e.key === 'Enter') { tryStartGame(); }
    if (e.key === 'Escape') {
      removeGameUI();
      window.__breakoutInjected = false;
      // Restore all event visibility
      document.querySelectorAll('[role="main"] [tabindex="0"], [role="main"] [data-eventchip]').forEach(b => { b.style.visibility = ""; });
    }
  });
  window.addEventListener('keyup', (e) => {
    if (!started) return;
    if (e.key === 'ArrowLeft') paddle.movingLeft = false;
    if (e.key === 'ArrowRight') paddle.movingRight = false;
  });
  window.addEventListener('resize', () => {
    if (!started) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    paddle.y = canvas.height - 35;
  });

  function drawEventOnCanvas(ctx, brick) {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = brick.color || "#43a047";
    const r = 8;
    ctx.beginPath();
    ctx.moveTo(brick.x + r, brick.y);
    ctx.lineTo(brick.x + brick.w - r, brick.y);
    ctx.quadraticCurveTo(brick.x + brick.w, brick.y, brick.x + brick.w, brick.y + r);
    ctx.lineTo(brick.x + brick.w, brick.y + brick.h - r);
    ctx.quadraticCurveTo(brick.x + brick.w, brick.y + brick.h, brick.x + brick.w - r, brick.y + brick.h);
    ctx.lineTo(brick.x + r, brick.y + brick.h);
    ctx.quadraticCurveTo(brick.x, brick.y + brick.h, brick.x, brick.y + brick.h - r);
    ctx.lineTo(brick.x, brick.y + r);
    ctx.quadraticCurveTo(brick.x, brick.y, brick.x + r, brick.y);
    ctx.closePath();
    ctx.fill();

    const txt = brick.text.replace(/\n/g, ' • ');
    ctx.font = "bold 13px Arial";
    ctx.fillStyle = "#222";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.save();
    ctx.beginPath();
    ctx.rect(brick.x + 6, brick.y + 6, brick.w - 12, brick.h - 12);
    ctx.clip();
    ctx.fillText(txt, brick.x + brick.w / 2, brick.y + brick.h / 2);
    ctx.restore();
    ctx.restore();
  }

  function draw() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    paddle.y = canvas.height - 35;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    calculatorDiv.innerHTML = `🧮 <b>Score: ${score}</b>`;

    ctx.fillStyle = "#1976d2";
    ctx.fillRect(paddle.x, paddle.y, paddle.w, paddle.h);

    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fillStyle = "#e53935";
    ctx.fill();
    ctx.closePath();

    bricks.forEach(brick => drawEventOnCanvas(ctx, brick));

    popAnimations.forEach(anim => {
      ctx.save();
      ctx.globalAlpha = anim.alpha;
      ctx.beginPath();
      ctx.rect(anim.x, anim.y, anim.w, anim.h);
      ctx.fillStyle = anim.color;
      ctx.fill();
      ctx.font = "20px Arial";
      ctx.fillStyle = "#444";
      ctx.fillText(`+${anim.points}`, anim.x + anim.w / 2 - 12, anim.y + anim.h / 2 + 7);
      ctx.restore();
    });

    if (win) {
      ctx.font = "bold 40px Arial";
      ctx.fillStyle = "#222";
      ctx.textAlign = "center";
      ctx.fillText("🎉 All events cleared! 🎉", canvas.width / 2, canvas.height / 2);
      ctx.font = "20px Arial";
      ctx.fillText("Refresh the page to play again.", canvas.width / 2, canvas.height / 2 + 40);
    }
  }

  function update() {
    if (win) return;

    if (paddle.movingLeft) paddle.x -= paddle.speed;
    if (paddle.movingRight) paddle.x += paddle.speed;
    paddle.x = Math.max(0, Math.min(window.innerWidth - paddle.w, paddle.x));

    ball.x += ball.dx;
    ball.y += ball.dy;

    if (ball.x - ball.r < 0 || ball.x + ball.r > window.innerWidth) ball.dx *= -1;
    if (ball.y - ball.r < 0) ball.dy *= -1;

    if (
      ball.y + ball.r >= paddle.y &&
      ball.x >= paddle.x &&
      ball.x <= paddle.x + paddle.w &&
      ball.dy > 0
    ) {
      ball.dy *= -1;
      const hitPos = (ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2);
      ball.dx = 10 * hitPos;
    }

    bricks.forEach(b => {
      if (b.el.style.visibility === "hidden") return;
      const rect = b.el.getBoundingClientRect();
      b.x = rect.left;
      b.y = rect.top;
      b.w = rect.width;
      b.h = rect.height;
    });

    for (let i = 0; i < bricks.length; i++) {
      const b = bricks[i];
      if (
        ball.x + ball.r > b.x &&
        ball.x - ball.r < b.x + b.w &&
        ball.y + ball.r > b.y &&
        ball.y - ball.r < b.y + b.h
      ) {
        popAnimations.push({
          x: b.x, y: b.y, w: b.w, h: b.h, color: b.color,
          alpha: 1, points: 100, timer: 0
        });
        b.el.style.visibility = "hidden";
        bricks.splice(i, 1);
        let overlapX = Math.min(ball.x + ball.r, b.x + b.w) - Math.max(ball.x - ball.r, b.x);
        let overlapY = Math.min(ball.y + ball.r, b.y + b.h) - Math.max(ball.y - ball.r, b.y);
        if (overlapX > overlapY) {
          ball.dy *= -1;
        } else {
          ball.dx *= -1;
        }
        score += 100;
        break;
      }
    }

    if (bricks.length === 0 && !win) win = true;

    if (ball.y - ball.r > window.innerHeight) {
      ball = initialBall();
      paddle.x = (window.innerWidth - paddle.w) / 2;
    }

    popAnimations.forEach(anim => {
      anim.timer += 1;
      anim.alpha -= 0.035;
      anim.y -= 1;
    });
    popAnimations = popAnimations.filter(anim => anim.alpha > 0.03);
  }

  function gameLoop() {
    update();
    draw();
    requestAnimationFrame(gameLoop);
  }

  setTimeout(() => {
    const info = document.createElement('div');
    window.__breakoutInfoDiv = info;
    info.innerText = "🎾 Press ENTER or move bar (← →) to start Breakout! ESC to exit.";
    Object.assign(info.style, {
      position: 'fixed',
      top: '16px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: 1000000,
      background: 'rgba(255,255,255,0.95)',
      color: '#222',
      fontWeight: 'bold',
      fontSize: '16px',
      padding: '8px 18px',
      borderRadius: '7px',
      boxShadow: '0 4px 16px rgba(0,0,0,0.08)',
      pointerEvents: 'auto'
    });
    document.body.appendChild(info);
    setTimeout(() => info.remove(), 4300);
  }, 400);
}
