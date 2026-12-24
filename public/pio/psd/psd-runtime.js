(() => {
  var __defProp = Object.defineProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // Runtime.src.ts
  var loadHandAxes = (..._a) => ({});
  var saveHandAxis = (..._a) => {
  };
  var clearHandAxes = (..._a) => {
  };
  var clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  var readPsd = (u8, opts) => window.agPsd.readPsd(u8, opts);
  function getRigger() {
    const r = window.Rigger;
    if (!r) throw new Error("Rigger \u672A\u52A0\u8F7D\uFF0C\u8BF7\u68C0\u67E5 index.html \u662F\u5426\u6B63\u786E\u5F15\u5165 vendor/anime2dr/rigger.js");
    return r;
  }
  function getGenericParts() {
    const g = window.GenericParts;
    if (!g) throw new Error("GenericParts \u672A\u52A0\u8F7D\uFF0C\u8BF7\u68C0\u67E5 index.html \u662F\u5426\u6B63\u786E\u5F15\u5165 vendor/anime2dr/genericparts.js");
    return g;
  }
  var DEFAULTS = {
    angleX: 0,
    angleY: 0,
    angleZ: 0,
    eyeOpenL: 1,
    eyeOpenR: 1,
    eyeX: 0,
    eyeY: 0,
    brow: 0,
    browAngL: 0,
    browAngR: 0,
    browAngSym: 0,
    mouthOpen: 0,
    mouthForm: 0,
    mouthCY: 0,
    mouthCAng: 0,
    mouthScale: 1,
    eyeCY: 0,
    eyeCAng: 0,
    eyeScaleL: 1,
    eyeScaleR: 1,
    body: 0,
    bodySwing: 0,
    armY: 0,
    armPos: 0,
    armL: 0,
    armR: 0,
    bust: 2.5,
    bustY: 1,
    bangL: 0,
    bangC: 0,
    bangR: 0,
    physAmp: 2,
    soft: 2,
    fhAmp: 2,
    fhSoft: 0.4,
    irisScale: 1,
    eyeEase: 0.3,
    mouthEase: 0.45
  };
  function sh(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader error");
    return s;
  }
  function smooth(t) {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  }
  var PsdRuntime = class {
    constructor(canvas) {
      __publicField(this, "canvas");
      __publicField(this, "gl", null);
      __publicField(this, "layers", []);
      __publicField(this, "A", null);
      __publicField(this, "CW", 768);
      __publicField(this, "CH", 768);
      /**
       * 角色包围盒「只增不减」的包络（画布坐标）。
       * 每帧的瞬时轮廓会随呼吸/眨眼/待机动作变化，直接拿它做屏幕边缘夹取，
       * 会让模型贴边时被反复推开又漂回（表现为"过一会动一下"），所以这里取运行期最大值。
       */
      __publicField(this, "charBounds", null);
      __publicField(this, "FS", 1);
      __publicField(this, "NP", null);
      __publicField(this, "BP", null);
      __publicField(this, "FC", null);
      __publicField(this, "CHEST", null);
      __publicField(this, "bounce", { x: 0, v: 0, dy: 0 });
      __publicField(this, "cur");
      __publicField(this, "tgt");
      __publicField(this, "t", 0);
      __publicField(this, "blinkT", -1);
      __publicField(this, "nextBlink", 0);
      __publicField(this, "rnd", { ax: 0, ay: 0, az: 0, bd: 0, ex: 0, ey: 0 });
      __publicField(this, "rndTarget", { ax: 0, ay: 0, az: 0, bd: 0, ex: 0, ey: 0 });
      __publicField(this, "nextRnd", 0);
      __publicField(this, "autoIdle", true);
      __publicField(this, "autoBlink", true);
      __publicField(this, "autoRand", true);
      __publicField(this, "locPos");
      __publicField(this, "locUV");
      __publicField(this, "locRes");
      __publicField(this, "locCut");
      __publicField(this, "locAl");
      __publicField(this, "_warnings", []);
      __publicField(this, "partsCount", 0);
      __publicField(this, "strandCount", 0);
      /**
       * 这套 PSD 里有没有白目层（eyewhite）。
       *
       * 虹膜（irides）是靠 stencil 裁剪到白目区域里才画的；没有白目层时 stencil 全为 0，
       * 所有虹膜片元都会 EQUAL 失败被丢弃 —— 表现为"眼睛是个空洞"。所以要先探测一次，
       * 没有白目时虹膜直接普通绘制，不做 stencil。
       */
      __publicField(this, "hasEyeWhite", false);
      /** 只有一条手臂图层（另一只手画在别的图层里）时为 true */
      __publicField(this, "singleHand", false);
      /** 用户拾取的手臂轴（按模型存 localStorage；空 = 用自动算的） */
      __publicField(this, "handAxes", {});
      /** 当前模型的标识（轴存储的 key） */
      __publicField(this, "modelKey", "");
      this.canvas = canvas;
      this.gl = canvas.getContext("webgl", {
        alpha: true,
        stencil: true,
        antialias: false,
        premultipliedAlpha: true
      });
      if (!this.gl) throw new Error("WebGL \u4E0D\u53EF\u7528");
      const gl = this.gl;
      const prog = gl.createProgram();
      gl.attachShader(prog, sh(
        gl,
        gl.VERTEX_SHADER,
        "attribute vec2 aPos; attribute vec2 aUV; uniform vec2 uRes; varying vec2 vUV;void main(){ vUV=aUV; vec2 c = aPos/uRes*2.0-1.0; gl_Position=vec4(c.x,-c.y,0.0,1.0); }"
      ));
      gl.attachShader(prog, sh(
        gl,
        gl.FRAGMENT_SHADER,
        "precision mediump float; varying vec2 vUV; uniform sampler2D uTex; uniform float uCut; uniform float uAlpha;void main(){ vec4 c=texture2D(uTex,vUV); if(c.a<uCut) discard; gl_FragColor=c*uAlpha; }"
      ));
      gl.linkProgram(prog);
      gl.useProgram(prog);
      this.locPos = gl.getAttribLocation(prog, "aPos");
      this.locUV = gl.getAttribLocation(prog, "aUV");
      this.locRes = gl.getUniformLocation(prog, "uRes");
      this.locCut = gl.getUniformLocation(prog, "uCut");
      this.locAl = gl.getUniformLocation(prog, "uAlpha");
      gl.enableVertexAttribArray(this.locPos);
      gl.enableVertexAttribArray(this.locUV);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      this.cur = { ...DEFAULTS };
      this.tgt = { ...DEFAULTS };
    }
    get warnings() {
      return this._warnings;
    }
    /** 角色包围盒包络（画布坐标，模型边缘补偿用）。缓变，不随单帧动画抖动。 */
    get characterBounds() {
      return this.charBounds;
    }
    /** 画布宽（PSD 尺寸） */
    get canvasWidth() {
      return this.CW;
    }
    /** 画布高（PSD 尺寸，非正方形画布时与宽不同） */
    get canvasHeight() {
      return this.CH;
    }
    /** 模型中轴 x（对称镜像用） */
    get centerX() {
      return this.NP.cx;
    }
    /** 解析 PSD 字节并构建 rig，返回 warnings */
    async load(u8) {
      const gl = this.gl;
      for (const L of this.layers) {
        gl.deleteTexture(L.tex);
        gl.deleteBuffer(L.vboPos);
        gl.deleteBuffer(L.vboUV);
        gl.deleteBuffer(L.ibo);
      }
      this.layers = [];
      const psd = readPsd(u8, { useImageData: true, skipThumbnail: true });
      const Rigger = getRigger();
      const GenericParts = getGenericParts();
      Rigger.cleanPsdLayers(psd);
      const g = {
        eyeL: GenericParts.get("eyeL"),
        eyeR: GenericParts.get("eyeR"),
        mouth: GenericParts.get("mouth")
      };
      let rig;
      try {
        rig = Rigger.buildRig(psd, { generic: g });
      } catch (e) {
        throw new Error(
          `PSD \u88C5\u914D\u5931\u8D25\uFF08\u56FE\u5C42\u7ED3\u6784\u53EF\u80FD\u5F02\u5E38\uFF09\uFF1A${e instanceof Error ? e.message : String(e)}`
        );
      }
      this._warnings = rig.warnings ?? [];
      this.CW = rig.canvas.w;
      this.CH = rig.canvas.h;
      if (Math.abs(this.CW - this.CH) / Math.max(this.CW, this.CH) > 0.05) {
        this._warnings.push(`\u753B\u5E03 ${this.CW}x${this.CH} \u975E\u6B63\u65B9\u5F62\uFF0C\u52A8\u753B\u53EF\u80FD\u53D8\u5F62\uFF08\u5EFA\u8BAE\u6B63\u65B9\u5F62 768~2048\uFF09`);
      }
      this.charBounds = null;
      this.A = rig.anchors;
      this.FS = this.A.faceScale;
      this.NP = this.A.neckPivot;
      this.BP = this.A.bodyPivot;
      this.FC = { x: this.A.face.cx, y: this.A.face.cy };
      this.CHEST = {
        cx: this.NP.cx,
        cy: this.A.neckBottom + (this.A.face.y1 - this.A.face.y0) * 0.6,
        rx: (this.A.face.x1 - this.A.face.x0) * 0.6,
        ry: (this.A.face.y1 - this.A.face.y0) * 0.45
      };
      for (const Lr of rig.layers) {
        const L = { ...Lr, bn: Rigger.baseName(Lr.name.replace(/_(l|r)$/, "")) };
        const cell = (L.phys ? 30 : 42) * Math.max(0.6, this.CW / 768);
        const nx = Math.max(2, Math.round(L.w / cell));
        const ny = Math.max(2, Math.round(L.h / cell));
        const nv = (nx + 1) * (ny + 1);
        const base = new Float32Array(nv * 2);
        const uv = new Float32Array(nv * 2);
        let k = 0;
        for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
          base[k] = L.x + L.w * i / nx;
          base[k + 1] = L.y + L.h * j / ny;
          uv[k] = i / nx;
          uv[k + 1] = j / ny;
          k += 2;
        }
        const idx = [];
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
          idx.push(a, b, c, b, d, c);
        }
        L.base = base;
        L.cur = new Float32Array(base);
        L.nIdx = idx.length;
        if (L.strands && L.strands.length) {
          const S = L.strands, nS = S.length;
          let spacing = 120;
          if (nS > 1) {
            const ds = [];
            for (let s = 1; s < nS; s++) ds.push(S[s].x - S[s - 1].x);
            ds.sort((a, b) => a - b);
            spacing = ds[ds.length >> 1];
          }
          const sig = spacing * 0.6;
          L.sw = new Float32Array(nv * nS);
          L.su = new Float32Array(nv);
          L.spr = S.map((s, i) => ({
            stiff: { x: 0, v: 0, dx: 0 },
            soft: { x: 0, v: 0, dx: 0 },
            phase: i * 1.37 + L.z
          }));
          for (let v = 0; v < nv; v++) {
            const x = base[v * 2], y = base[v * 2 + 1];
            let tot = 0;
            for (let s = 0; s < nS; s++) {
              const w = Math.exp(-Math.pow((x - S[s].x) / sig, 2));
              L.sw[v * nS + s] = w;
              tot += w;
            }
            let rY = 0, tY = 0;
            if (tot > 1e-6) {
              for (let s = 0; s < nS; s++) {
                L.sw[v * nS + s] /= tot;
                rY += L.sw[v * nS + s] * S[s].rootY;
                tY += L.sw[v * nS + s] * S[s].tipY;
              }
            } else {
              L.sw[v * nS + 0] = 1;
              rY = S[0].rootY;
              tY = S[0].tipY;
            }
            L.su[v] = Math.min(1, Math.max(0, (y - rY) / Math.max(1, tY - rY)));
          }
          if (L.bn === "front hair") {
            const fw = this.A.face.x1 - this.A.face.x0, fcx = this.A.face.cx;
            const f = 36, b1 = fcx - fw * 0.22, b2 = fcx + fw * 0.22;
            L.bw = new Float32Array(nv * 3);
            for (let v = 0; v < nv; v++) {
              const x = base[v * 2];
              const s1 = smooth((x - b1) / f + 0.5), s2 = smooth((x - b2) / f + 0.5);
              L.bw[v * 3] = 1 - s1;
              L.bw[v * 3 + 1] = s1 * (1 - s2);
              L.bw[v * 3 + 2] = s2;
            }
          }
        }
        L.vboPos = gl.createBuffer();
        L.vboUV = gl.createBuffer();
        L.ibo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, L.vboUV);
        gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, L.ibo);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
        const idata = new ImageData(new Uint8ClampedArray(Lr.img.data), Lr.img.width, Lr.img.height);
        L.tex = this.mkTex(idata);
        this.layers.push(L);
      }
      this.canvas.width = this.CW;
      this.canvas.height = this.CH;
      this.partsCount = this.layers.length;
      this.hasEyeWhite = this.layers.some(
        // 名字是白目、且内容不是全透明（有些拆分 PSD 会留一个空的 eyewhite 层，
        // 那种层写不进 stencil，等同没有白目）
        (L) => L.name.indexOf("eyewhite") === 0 && (L.coverage ?? 1) > 1e-3
      );
      this.strandCount = this.layers.reduce((s, L) => s + (L.strands ? L.strands.length : 0), 0);
      this.singleHand = this.layers.filter((L) => L.bn === "handwear").length <= 1;
      const handSig = this.layers.filter((L) => L.bn === "handwear").map((L) => `${L.name}:${L.x},${L.y},${L.w},${L.h}`).join("|");
      this.modelKey = `${this.CW}x${this.CH}/${this.layers.length}/${handSig}`;
      this.handAxes = loadHandAxes(this.modelKey);
      this.cur = { ...DEFAULTS };
      this.tgt = { ...DEFAULTS };
      return this._warnings;
    }
    mkTex(imgData) {
      const gl = this.gl;
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imgData);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }
    set autoIdleOn(v) {
      this.autoIdle = v;
    }
    set autoBlinkOn(v) {
      this.autoBlink = v;
    }
    set autoRandOn(v) {
      this.autoRand = v;
    }
    /** 每帧调用。overrides 为外部驱动（音乐/鼠标/点击）目标值 */
    update(dt, overrides) {
      const gl = this.gl;
      if (gl.isContextLost()) return;
      if (!this.layers.length || !this.A) return;
      this.tgt.eyeOpenL = 1;
      this.tgt.eyeOpenR = 1;
      const now = performance.now() / 1e3;
      const t = now;
      this.t = t;
      dt = Math.min(0.05, dt);
      if (overrides) {
        for (const k in overrides) {
          const v = overrides[k];
          if (v !== void 0) this.tgt[k] = v;
        }
      }
      if (this.autoIdle) {
        this.tgt.angleX += 0.045 * Math.sin(t * 0.21);
        this.tgt.angleY += 0.03 * Math.sin(t * 0.17 + 1.7);
        this.tgt.angleZ += 0.02 * Math.sin(t * 0.13 + 0.5);
        this.tgt.body += 0.035 * Math.sin(t * 0.11 + 2.1);
      }
      if (this.autoRand) {
        if (now * 1e3 > this.nextRnd) {
          this.nextRnd = now * 1e3 + 4e3 + Math.random() * 5e3;
          this.rndTarget.ax = (Math.random() * 2 - 1) * 0.16;
          this.rndTarget.ay = (Math.random() * 2 - 1) * 0.09;
          this.rndTarget.az = (Math.random() * 2 - 1) * 0.05;
          this.rndTarget.bd = (Math.random() * 2 - 1) * 0.05;
          this.rndTarget.ex = (Math.random() * 2 - 1) * 0.26;
          this.rndTarget.ey = (Math.random() * 2 - 1) * 0.15;
        }
        const k = Math.min(1, dt * 1.4);
        this.rnd.ax += (this.rndTarget.ax - this.rnd.ax) * k;
        this.rnd.ay += (this.rndTarget.ay - this.rnd.ay) * k;
        this.rnd.az += (this.rndTarget.az - this.rnd.az) * k;
        this.rnd.bd += (this.rndTarget.bd - this.rnd.bd) * k;
        this.rnd.ex += (this.rndTarget.ex - this.rnd.ex) * k;
        this.rnd.ey += (this.rndTarget.ey - this.rnd.ey) * k;
        this.tgt.angleX = clamp(this.tgt.angleX + this.rnd.ax, -1, 1);
        this.tgt.angleY = clamp(this.tgt.angleY + this.rnd.ay, -1, 1);
        this.tgt.angleZ = clamp(this.tgt.angleZ + this.rnd.az, -1, 1);
        this.tgt.body = clamp(this.tgt.body + this.rnd.bd, -1, 1);
        this.tgt.eyeX = clamp(this.tgt.eyeX + this.rnd.ex, -1, 1);
        this.tgt.eyeY = clamp(this.tgt.eyeY + this.rnd.ey, -1, 1);
      }
      if (this.autoBlink) {
        const ms = now * 1e3;
        if (this.blinkT < 0 && ms > this.nextBlink) {
          this.blinkT = 0;
          this.nextBlink = ms + 1600 + Math.random() * 3800;
          if (Math.random() < 0.18) this.nextBlink = ms + 280;
        }
        if (this.blinkT >= 0) {
          this.blinkT += dt;
          const d = this.blinkT;
          let v;
          if (d < 0.08) v = 1 - d / 0.08;
          else if (d < 0.42) v = 0;
          else if (d < 0.58) v = (d - 0.42) / 0.16;
          else {
            v = 1;
            this.blinkT = -1;
          }
          this.tgt.eyeOpenL = Math.min(this.tgt.eyeOpenL, v);
          this.tgt.eyeOpenR = Math.min(this.tgt.eyeOpenR, v);
        }
      }
      for (const k in this.cur) {
        this.cur[k] += (this.tgt[k] - this.cur[k]) * Math.min(1, dt * 14);
      }
      const e = { ...this.cur };
      e.breath = 0.5 + 0.5 * Math.sin(t * 2 * Math.PI / 3.4);
      e.breathHead = 0.5 + 0.5 * Math.sin(t * 2 * Math.PI / 3.4 - 0.6);
      const headDX = (e.angleX * 14 + e.angleZ * 0.07 * (this.NP.cy - this.FC.y)) * this.FS;
      for (const L of this.layers) {
        if (!L.spr) continue;
        for (const sp of L.spr) {
          const wind = this.autoIdle ? 1.8 * Math.sin(t * 0.8 + sp.phase) + 1 * Math.sin(t * 1.9 + sp.phase * 2.3) : 0;
          const txv = headDX + wind * this.FS;
          let kk = 70, cc = 9;
          let axv = -kk * (sp.stiff.x - txv) - cc * sp.stiff.v;
          sp.stiff.v += axv * dt;
          sp.stiff.x += sp.stiff.v * dt;
          sp.stiff.dx = -(sp.stiff.x - txv) * 2.2;
          kk = 16;
          cc = 1.3;
          axv = -kk * (sp.soft.x - txv) - cc * sp.soft.v;
          sp.soft.v += axv * dt;
          sp.soft.x += sp.soft.v * dt;
          sp.soft.dx = -(sp.soft.x - txv) * 3;
        }
      }
      const bustTgt = (e.breath * 3 - e.angleY * 6 + e.body * 4) * this.FS;
      const kk2 = 140, cc2 = 4.2;
      const aa = -kk2 * (this.bounce.x - bustTgt) - cc2 * this.bounce.v;
      this.bounce.v += aa * dt;
      this.bounce.x += this.bounce.v * dt;
      this.bounce.dy = -(this.bounce.x - bustTgt) * 3;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clearStencil(0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      gl.uniform2f(this.locRes, this.CW, this.CH);
      for (const L of this.layers) {
        const fa = this.fadeAlpha(L, e);
        const alpha = fa * (L.opacity ?? 1);
        if (alpha < 4e-3 && !(L.fade === "eyeOpen" && L.name.indexOf("eyewhite") === 0)) continue;
        this.deform(L, e);
        gl.uniform1f(this.locAl, alpha);
        gl.bindBuffer(gl.ARRAY_BUFFER, L.vboPos);
        gl.bufferData(gl.ARRAY_BUFFER, L.cur, gl.DYNAMIC_DRAW);
        gl.vertexAttribPointer(this.locPos, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, L.vboUV);
        gl.vertexAttribPointer(this.locUV, 2, gl.FLOAT, false, 0, 0);
        gl.bindTexture(gl.TEXTURE_2D, L.tex);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, L.ibo);
        if (L.name.indexOf("eyewhite") === 0) {
          gl.enable(gl.STENCIL_TEST);
          gl.stencilFunc(gl.ALWAYS, 1, 255);
          gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
          gl.uniform1f(this.locCut, 0.25);
          gl.drawElements(gl.TRIANGLES, L.nIdx, gl.UNSIGNED_SHORT, 0);
          gl.disable(gl.STENCIL_TEST);
          gl.uniform1f(this.locCut, 0);
        } else if (L.name.indexOf("irides") === 0 && this.hasEyeWhite) {
          gl.enable(gl.STENCIL_TEST);
          gl.stencilFunc(gl.EQUAL, 1, 255);
          gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
          gl.drawElements(gl.TRIANGLES, L.nIdx, gl.UNSIGNED_SHORT, 0);
          gl.disable(gl.STENCIL_TEST);
        } else {
          gl.drawElements(gl.TRIANGLES, L.nIdx, gl.UNSIGNED_SHORT, 0);
        }
      }
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const L of this.layers) {
        if (this.fadeAlpha(L, e) * (L.opacity ?? 1) < 0.01) continue;
        if ((L.coverage ?? 1) < 3e-3) continue;
        const n = L.cur.length;
        for (let i = 0; i < n; i += 2) {
          const cx = L.cur[i], cy = L.cur[i + 1];
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
        }
      }
      if (minX < maxX) {
        const s = this.charBounds;
        this.charBounds = s ? {
          left: Math.min(s.left, minX),
          top: Math.min(s.top, minY),
          right: Math.max(s.right, maxX),
          bottom: Math.max(s.bottom, maxY)
        } : { left: minX, top: minY, right: maxX, bottom: maxY };
      }
    }
    /** 自动算出来的手臂轴：拆过手的图层 = 该手内侧上角；否则退回中轴 + 肩线 */
    autoHandAxis(L, isLeft) {
      const perHand = L.side === "L" || L.side === "R";
      return perHand ? { x: isLeft ? L.x + L.w : L.x, y: L.y } : { x: this.NP.cx, y: L.y + 75 * this.FS };
    }
    /** 图层是屏幕左还是右手（拆过的按包围盒中心判） */
    handSideOf(L, vertexIsLeft) {
      const perHand = L.side === "L" || L.side === "R";
      const isLeft = perHand ? L.x + L.w / 2 < this.NP.cx : vertexIsLeft;
      return isLeft ? "L" : "R";
    }
    /** 供轴心拾取器：列出所有手臂图层的包围盒与当前轴 */
    handAxisInfo() {
      const out = [];
      for (const L of this.layers) {
        if (L.bn !== "handwear") continue;
        const perHand = L.side === "L" || L.side === "R";
        const isLeft = perHand ? L.x + L.w / 2 < this.NP.cx : true;
        const side = this.handSideOf(L, isLeft);
        const auto = this.autoHandAxis(L, isLeft);
        const picked = perHand ? isLeft ? this.handAxes.L : this.handAxes.R : void 0;
        out.push({ side, name: L.name, x: L.x, y: L.y, w: L.w, h: L.h, axis: picked ?? auto, auto, perHand });
      }
      return out;
    }
    /** 供轴心拾取器：设置并持久化某侧的轴 */
    setHandAxis(side, x, y) {
      this.handAxes = { ...this.handAxes, [side]: { x: Math.round(x), y: Math.round(y) } };
      if (this.modelKey) saveHandAxis(this.modelKey, side, { x, y });
    }
    /** 清空拾取的轴（回到自动值） */
    resetHandAxes() {
      this.handAxes = {};
      if (this.modelKey) clearHandAxes(this.modelKey);
    }
    get handAxisModelKey() {
      return this.modelKey;
    }
    fadeAlpha(L, e) {
      if (!L.fade) return 1;
      if (L.fade === "eyeOpen") {
        const v = L.side === "L" ? e.eyeOpenL : e.eyeOpenR;
        return smooth((v - (0.1 + e.eyeEase * 0.45)) / 0.15);
      }
      if (L.fade === "eyeClose") {
        const v = L.side === "L" ? e.eyeOpenL : e.eyeOpenR;
        return 1 - smooth((v - (0.1 + e.eyeEase * 0.45)) / 0.15);
      }
      if (L.fade === "eyeClose2") {
        const v = L.side === "L" ? e.eyeOpenL : e.eyeOpenR;
        return 1 - smooth((v - (0.1 + e.eyeEase * 0.45)) / 0.15);
      }
      if (L.fade === "mouthOpen") return smooth((e.mouthOpen - (0.05 + e.mouthEase * 0.35)) / 0.12);
      if (L.fade === "mouthClose") return 1 - smooth((e.mouthOpen - (0.05 + e.mouthEase * 0.35)) / 0.12);
      return 1;
    }
    deform(L, e) {
      const b = L.base, o = L.cur, n = b.length;
      const A = this.A;
      const isHead = L.group === "head";
      const az = e.angleZ * 0.2, cz = Math.cos(az), sz = Math.sin(az);
      const ab = e.body * 0.085, cb = Math.cos(ab), sb = Math.sin(ab);
      const bn = L.bn;
      const eyeSide = L.side;
      const EA = eyeSide === "L" ? A.eyeL : eyeSide === "R" ? A.eyeR : null;
      const vOpen = eyeSide === "L" ? e.eyeOpenL : e.eyeOpenR;
      const mo = e.mouthOpen;
      const mHalfW = (A.mouth.x1 - A.mouth.x0) / 2;
      const nS = L.strands ? L.strands.length : 0;
      const bcx = L.x + L.w / 2, bcy = L.y + L.h / 2;
      const isFH = bn === "front hair";
      for (let k = 0; k < n; k += 2) {
        let x = b[k], y = b[k + 1];
        const vi = k >> 1;
        if (EA && bn === "eye_close") {
          const sE = eyeSide === "L" ? e.eyeScaleL : e.eyeScaleR;
          if (sE !== 1) {
            const cxE = (EA.x0 + EA.x1) / 2, cyE = (EA.y0 + EA.y1) / 2;
            x = cxE + (x - cxE) * sE;
            y = cyE + (y - cyE) * sE;
          }
        }
        if (bn === "mouth_open" || bn === "mouth_close") {
          const sM = e.mouthScale;
          if (sM !== 1) {
            x = A.mouth.cx + (x - A.mouth.cx) * sM;
            y = A.mouth.cy + (y - A.mouth.cy) * sM;
          }
        }
        if (L.fade === "eyeOpen" && EA) {
          if (bn === "irides") {
            const isc = e.irisScale;
            x = EA.icx + (x - EA.icx) * isc;
            y = EA.icy + (y - EA.icy) * isc;
            x += e.eyeX * 11 * this.FS;
            y += e.eyeY * 6 * this.FS;
            const tl = smooth((0.32 - vOpen) / 0.32);
            y = EA.closeY + (y - EA.closeY) * (1 - 0.8 * tl);
          } else {
            y = EA.closeY + (y - EA.closeY) * (1 - 0.85 * (1 - vOpen));
          }
        }
        if (L.fade === "eyeClose" && EA) {
          y -= vOpen * 3;
          y += e.eyeCY * 14 * this.FS;
          const thE = e.eyeCAng * 0.3 * (eyeSide === "L" ? 1 : -1);
          if (thE) {
            const ct = Math.cos(thE), st = Math.sin(thE), rx = x - bcx, ry = y - bcy;
            x = bcx + rx * ct - ry * st;
            y = bcy + rx * st + ry * ct;
          }
        }
        if (bn === "eyebrow") {
          y += (-e.brow * 9 + (1 - vOpen) * 3.5) * this.FS;
          const th = (eyeSide === "L" ? e.browAngL + e.browAngSym : e.browAngR - e.browAngSym) * 0.3;
          if (th) {
            const ct = Math.cos(th), st = Math.sin(th), rx = x - bcx, ry = y - bcy;
            x = bcx + rx * ct - ry * st;
            y = bcy + rx * st + ry * ct;
          }
        }
        if (L.fade === "mouthOpen") {
          y = A.mouth.y0 + (y - A.mouth.y0) * (0.5 + 0.5 * mo);
          const q = Math.pow(Math.abs(x - A.mouth.cx) / (mHalfW + 4), 1.5);
          y -= e.mouthForm * 6 * this.FS * (q - 0.35);
        }
        if (L.fade === "mouthClose") {
          y += e.mouthCY * 14 * this.FS;
          const thM = e.mouthCAng * 0.35;
          if (thM) {
            const ct = Math.cos(thM), st = Math.sin(thM), rx = x - A.mouth.cx, ry = y - A.mouth.cy;
            x = A.mouth.cx + rx * ct - ry * st;
            y = A.mouth.cy + rx * st + ry * ct;
          }
        }
        if (bn === "face" && y > A.mouth.cy) {
          y += mo * 6 * this.FS * smooth((y - A.mouth.cy) / (A.face.y1 - A.mouth.cy));
        }
        let hw = isHead ? 1 : L.group === "body" ? 0.16 : 0;
        if (bn === "neck") hw = 0.55 * smooth((A.neckBottom - y) / Math.max(1, A.neckBottom - A.neckTop));
        if (hw > 0) {
          let rx = x - this.NP.cx, ry = y - this.NP.cy;
          const rx2 = rx * cz - ry * sz, ry2 = rx * sz + ry * cz;
          x += (rx2 - rx) * hw;
          y += (ry2 - ry) * hw;
          const dd = L.depth;
          x += hw * this.FS * (e.angleX * (18 + 40 * (dd - 1)) + e.angleX * (this.NP.cy - y) * 0.075);
          y += hw * this.FS * (-e.angleY * (16 + 30 * (dd - 1)) - e.angleY * (dd - 1) * (y - this.FC.y) * 0.05);
        }
        if (L.group === "body" && L.bn !== "neck" && e.bodySwing !== 0) {
          const ang = e.bodySwing * 0.35;
          const ca = Math.cos(ang), sa = Math.sin(ang);
          const rx = x - this.NP.cx, ry = y - this.NP.cy;
          x = this.NP.cx + rx * ca - ry * sa;
          y = this.NP.cy + rx * sa + ry * ca;
        }
        y -= (L.group === "body" ? e.breath * 2 : e.breathHead * 1.6) * this.FS;
        if (bn === "topwear" && y < this.CHEST.cy) {
          y -= e.breath * 2.2 * this.FS * smooth((this.CHEST.cy - y) / (this.CHEST.ry * 2));
        }
        if (bn === "topwear") x = this.NP.cx + (x - this.NP.cx) * (1 + e.breath * 3e-3);
        if (bn === "topwear") {
          const gx = (x - this.CHEST.cx) / this.CHEST.rx;
          const gy = (y - (this.CHEST.cy + e.bustY * 70 * this.FS)) / this.CHEST.ry;
          y += this.bounce.dy * e.bust * Math.exp(-gx * gx - gy * gy);
        }
        if (bn === "handwear") {
          const bx = L.base[vi * 2], by = L.base[vi * 2 + 1];
          const perHand = L.side === "L" || L.side === "R";
          const isLeft = perHand ? L.x + L.w / 2 < this.NP.cx : bx < this.NP.cx;
          const auto = this.autoHandAxis(L, isLeft);
          const picked = perHand ? isLeft ? this.handAxes.L : this.handAxes.R : void 0;
          const px = picked ? picked.x : auto.x;
          const py = picked ? picked.y : auto.y;
          const drive = this.singleHand ? Math.abs(e.armL || 0) >= Math.abs(e.armR || 0) ? e.armL || 0 : e.armR || 0 : isLeft ? e.armL || 0 : e.armR || 0;
          const ang = (e.armY * 0.5 + drive) * 0.75;
          if (Math.abs(ang) > 1e-4) {
            const ca = Math.cos(ang), sa = Math.sin(ang) * (isLeft ? 1 : -1);
            const dxOther = x - bx, dyOther = y - by;
            const rxv = bx - px, ryv = by - py;
            x = px + rxv * ca - ryv * sa + dxOther;
            y = py + rxv * sa + ryv * ca + dyOther;
          }
        }
        if (nS) {
          const u = isFH ? Math.min(1, L.su[vi] * 1.6) : L.su[vi];
          const amp = Math.pow(u, isFH ? 1.8 : 2.1) * (isFH ? e.fhAmp : e.physAmp);
          const softMix = Math.pow(u, 1.2) * (isFH ? e.fhSoft : e.soft);
          let dx = 0;
          for (let s = 0; s < nS; s++) {
            const w = L.sw[vi * nS + s];
            if (w < 1e-3) continue;
            const sp = L.spr[s];
            dx += w * (sp.stiff.dx * (1 - softMix) + sp.soft.dx * softMix);
          }
          x += dx * amp;
          y += Math.abs(dx) * amp * 0.12;
        }
        o[k] = x;
        o[k + 1] = y;
      }
      if (Math.abs(ab) > 1e-4) {
        for (let k = 0; k < n; k += 2) {
          const rx = o[k] - this.BP.cx, ry = o[k + 1] - this.BP.cy;
          o[k] = this.BP.cx + rx * cb - ry * sb;
          o[k + 1] = this.BP.cy + rx * sb + ry * cb;
        }
      }
    }
    destroy() {
      const gl = this.gl;
      if (!gl) return;
      for (const L of this.layers) {
        gl.deleteTexture(L.tex);
        gl.deleteBuffer(L.vboPos);
        gl.deleteBuffer(L.vboUV);
        gl.deleteBuffer(L.ibo);
      }
      this.layers = [];
      try {
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      } catch {
      }
    }
  };
  if (typeof window !== "undefined") {
    window.PsdPetRuntime = { PsdRuntime, DEFAULTS };
  }
})();
