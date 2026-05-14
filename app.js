(() => {
  const $ = (id) => document.getElementById(id);

  const costInput = $("cost");
  const nameInput = $("name");
  const effectInput = $("effect");
  const typeSelect = $("type");
  const artFile = $("artFile");
  const costDisplay = $("costDisplay");
  const nameDisplay = $("nameDisplay");
  const effectDisplay = $("effectDisplay");
  const typeDisplay = $("typeDisplay");
  const artPreview = $("artPreview");
  const btnExport = $("btnExport");
  const btnClearArt = $("btnClearArt");

  /** 与 styles.css 一致；卡图区与 art-mask 白区外接矩形一致（2400：775,692,1195×681） */
  const REF = 520;
  const CARD = 2400;
  const LAYOUT = {
    cost: { x: 154 / REF, y: 99 / REF, w: 0.14, h: 0.12 },
    name: { x: 233 / REF, y: 86 / REF, w: 172 / REF, h: 0.11 },
    art: { x: 775 / CARD, y: 692 / CARD, w: 1195 / CARD, h: 681 / CARD },
    effect: { x: 175 / REF, y: 305 / REF, w: 236 / REF, h: 105 / REF },
    type: { x: 221 / REF, y: 422 / REF, w: 139 / REF, h: 35 / REF },
  };

  const TYPE_CLASS = {
    攻击牌: "type-attack",
    技能牌: "type-skill",
    能力牌: "type-power",
  };

  let artObjectUrl = null;

  function sync() {
    costDisplay.textContent = costInput.value.trim() || "0";
    nameDisplay.textContent = nameInput.value.trim();
    effectDisplay.textContent = effectInput.value.trim();
    const t = typeSelect.value;
    typeDisplay.textContent = t;
    typeDisplay.className = "zone type " + (TYPE_CLASS[t] || "type-attack");
  }

  function setArtFromFile(file) {
    if (artObjectUrl) {
      URL.revokeObjectURL(artObjectUrl);
      artObjectUrl = null;
    }
    if (!file) {
      artPreview.hidden = true;
      artPreview.removeAttribute("src");
      return;
    }
    artObjectUrl = URL.createObjectURL(file);
    artPreview.onload = () => {
      artPreview.hidden = false;
    };
    artPreview.src = artObjectUrl;
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("图片加载失败: " + src));
      img.src = src;
    });
  }

  /** 将黑白遮罩转为 alpha（亮=不透明），与 CSS mask-mode: luminance 一致 */
  function luminanceMaskCanvas(maskImg, w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const cctx = c.getContext("2d");
    if (!cctx) return null;
    cctx.drawImage(maskImg, 0, 0, w, h);
    const imgData = cctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      d[i] = 255;
      d[i + 1] = 255;
      d[i + 2] = 255;
      d[i + 3] = lum;
    }
    cctx.putImageData(imgData, 0, 0);
    return c;
  }

  /** 单行（无换行符）按宽度折行 */
  function breakSegmentToLines(ctx, segment, maxWidth) {
    const out = [];
    let line = "";
    for (const ch of segment) {
      const test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line) {
        out.push(line);
        line = ch;
      } else {
        line = test;
      }
    }
    if (line) out.push(line);
    return out;
  }

  /** 先按回车分段，再对每段自动折行；空段保留为空行 */
  function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
    if (!text) return;
    let yy = y;
    const blocks = text.split(/\r?\n/);
    for (const block of blocks) {
      if (block === "") {
        yy += lineHeight;
        continue;
      }
      const sublines = breakSegmentToLines(ctx, block, maxWidth);
      for (const l of sublines) {
        ctx.strokeText(l, x, yy);
        ctx.fillText(l, x, yy);
        yy += lineHeight;
      }
    }
  }

  async function exportPng() {
    await document.fonts.ready.catch(() => {});

    const W = 2400;
    const H = 2400;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const frame = await loadImage("assets/frame.png");
    const sword = await loadImage("assets/sword.png");
    let maskImg = null;
    try {
      maskImg = await loadImage("assets/art-mask.png");
    } catch {
      maskImg = null;
    }

    ctx.drawImage(frame, 0, 0, W, H);

    const { art } = LAYOUT;
    const ax = art.x * W;
    const ay = art.y * H;
    const aw = art.w * W;
    const ah = art.h * H;
    if (artPreview.complete && artPreview.naturalWidth && !artPreview.hidden) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(ax, ay, aw, ah);
      ctx.clip();
      const iw = artPreview.naturalWidth;
      const ih = artPreview.naturalHeight;
      const scale = Math.max(aw / iw, ah / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      const dx = ax + (aw - dw) / 2;
      const dy = ay + (ah - dh) / 2;
      ctx.drawImage(artPreview, dx, dy, dw, dh);
      if (maskImg) {
        const maskC = luminanceMaskCanvas(maskImg, W, H);
        if (maskC) {
          ctx.globalCompositeOperation = "destination-in";
          ctx.drawImage(maskC, 0, 0, W, H);
          ctx.globalCompositeOperation = "source-over";
        }
      }
      ctx.restore();
    }

    ctx.drawImage(sword, 0, 0, W, H);

    const cost = costInput.value.trim() || "0";
    const name = nameInput.value.trim();
    const effect = effectInput.value.trim();
    const type = typeSelect.value;

    const fz = Math.round(W * 0.04);
    const strokeW = Math.max(6, Math.round(fz * 0.14));
    ctx.font = `900 ${fz}px 'Noto Serif SC','Microsoft YaHei',serif`;
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    ctx.lineWidth = strokeW;
    ctx.strokeStyle = "#ffffff";
    ctx.textAlign = "center";

    const cx = (LAYOUT.cost.x + LAYOUT.cost.w / 2) * W;
    const cy = (LAYOUT.cost.y + LAYOUT.cost.h / 2) * H;
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#1a1206";
    ctx.strokeText(cost, cx, cy);
    ctx.fillText(cost, cx, cy);

    ctx.fillStyle = "#2a1a0a";
    const nx = (LAYOUT.name.x + LAYOUT.name.w / 2) * W;
    const ny = (LAYOUT.name.y + LAYOUT.name.h / 2) * H;
    ctx.strokeText(name, nx, ny);
    ctx.fillText(name, nx, ny);

    ctx.textBaseline = "top";
    ctx.fillStyle = "#1e140a";
    const lineH = Math.max(40, Math.round(fz * 1.28));
    const ex = (LAYOUT.effect.x + LAYOUT.effect.w / 2) * W;
    const ey = LAYOUT.effect.y * H + Math.round(fz * 0.32);
    const ew = LAYOUT.effect.w * W - 24;
    wrapText(ctx, effect, ex, ey, ew, lineH);

    const colors = {
      攻击牌: "#6b1510",
      技能牌: "#0d4d2f",
      能力牌: "#1a2f6b",
    };
    ctx.textBaseline = "middle";
    ctx.fillStyle = colors[type] || "#2a1a0a";
    const tx = (LAYOUT.type.x + LAYOUT.type.w / 2) * W;
    const ty = (LAYOUT.type.y + LAYOUT.type.h / 2) * H;
    ctx.strokeText(type, tx, ty);
    ctx.fillText(type, tx, ty);

    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = (name || "card") + ".png";
    a.click();
  }

  costInput.addEventListener("input", sync);
  nameInput.addEventListener("input", sync);
  effectInput.addEventListener("input", sync);
  typeSelect.addEventListener("change", sync);
  artFile.addEventListener("change", () => {
    const f = artFile.files && artFile.files[0];
    setArtFromFile(f || null);
  });
  btnClearArt.addEventListener("click", () => {
    artFile.value = "";
    setArtFromFile(null);
  });
  btnExport.addEventListener("click", () => {
    exportPng().catch((e) => {
      console.error(e);
      alert("导出失败，请确认 assets 内卡框与剑图存在，且使用 http 方式打开页面（不要用 file:// 若浏览器拦截本地图）。");
    });
  });

  sync();
})();
