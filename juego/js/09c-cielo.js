  // ================================================================ CIELO FÍSICO (bloque 5.4)
  // Modelo de Preetham, portado de three/examples/jsm/objects/Sky.js (MIT) sin las nubes (el juego tiene las suyas):
  // el color sale de la dispersión de Rayleigh y Mie con el sol a la altura y el rumbo de la hora del campo. Para que
  // cada mundo conserve su identidad se mezcla un 30 % con el color de cielo del mundo, y por debajo del horizonte se
  // funde con el color del suelo o del mar. Los mundos de noche (estrellas) y la calidad baja usan el degradado de
  // siempre. El mismo cielo se usa para el mapa de entorno (PMREM), que solo se rehace al cambiar de campo.
  const CIELO_HORA = {
    dia: { tur: 2.2, ray: 1.1, mie: 0.004, g: 0.78 }, manana: { tur: 3.2, ray: 1.5, mie: 0.005, g: 0.8 },
    mediodia: { tur: 1.8, ray: 0.9, mie: 0.003, g: 0.75 }, tarde: { tur: 4, ray: 1.8, mie: 0.006, g: 0.82 },
    atardecer: { tur: 7, ray: 2.8, mie: 0.008, g: 0.86 }
  };
  function cieloFisicoMat(theme, H, gnd) {
    const nombre = Object.keys(HORAS).find((k) => HORAS[k] === H) || 'dia', P = CIELO_HORA[nombre] || CIELO_HORA.dia;
    const el = H.elev * Math.PI / 180, az = H.az * Math.PI / 180;
    return new THREE.ShaderMaterial({
      uniforms: {
        turbidity: { value: P.tur }, rayleigh: { value: P.ray }, mieCoefficient: { value: P.mie }, mieDirectionalG: { value: P.g },
        sunPosition: { value: new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)) },
        colTema: { value: new THREE.Color(theme.sky) }, colSuelo: { value: gnd.clone() }, brillo: { value: 0.3 }, mezclaTema: { value: 0.25 }
      },
      vertexShader: `uniform vec3 sunPosition; uniform float rayleigh; uniform float turbidity; uniform float mieCoefficient;
        varying vec3 vWorldPosition; varying vec3 vSunDirection; varying float vSunfade; varying vec3 vBetaR; varying vec3 vBetaM; varying float vSunE;
        const float e = 2.718281828459045; const float pi = 3.141592653589793;
        const vec3 totalRayleigh = vec3(5.804542996261093E-6, 1.3562911419845635E-5, 3.0265902468824876E-5);
        const vec3 MieConst = vec3(1.8399918514433978E14, 2.7798023919660528E14, 4.0790479543861094E14);
        const float cutoffAngle = 1.6110731556870734; const float steepness = 1.5; const float EE = 1000.0;
        float sunIntensity(float c) { c = clamp(c, -1.0, 1.0); return EE * max(0.0, 1.0 - pow(e, -((cutoffAngle - acos(c)) / steepness))); }
        vec3 totalMie(float T) { float c = (0.2 * T) * 10E-18; return 0.434 * c * MieConst; }
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0); vWorldPosition = wp.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w;
          vSunDirection = normalize(sunPosition); vSunE = sunIntensity(vSunDirection.y);
          vSunfade = 1.0 - clamp(1.0 - exp((sunPosition.y / 450000.0)), 0.0, 1.0);
          vBetaR = totalRayleigh * (rayleigh - (1.0 - vSunfade)); vBetaM = totalMie(turbidity) * mieCoefficient;
        }`,
      fragmentShader: `varying vec3 vWorldPosition; varying vec3 vSunDirection; varying vec3 vBetaR; varying vec3 vBetaM; varying float vSunE;
        uniform float mieDirectionalG; uniform vec3 colTema; uniform vec3 colSuelo; uniform float brillo; uniform float mezclaTema;
        const float pi = 3.141592653589793; const float rayleighZenithLength = 8.4E3; const float mieZenithLength = 1.25E3;
        const float sunAngularDiameterCos = 0.9999566769464484; const float T3 = 0.05968310365946075; const float T4 = 0.07957747154594767;
        float rayleighPhase(float c) { return T3 * (1.0 + c * c); }
        float hgPhase(float c, float g) { float g2 = g * g; return T4 * ((1.0 - g2) / pow(1.0 - 2.0 * g * c + g2, 1.5)); }
        void main() {
          vec3 direction = normalize(vWorldPosition - cameraPosition);
          float zenithAngle = acos(max(0.0, direction.y));
          float inverse = 1.0 / (cos(zenithAngle) + 0.15 * pow(93.885 - ((zenithAngle * 180.0) / pi), -1.253));
          vec3 Fex = exp(-(vBetaR * rayleighZenithLength * inverse + vBetaM * mieZenithLength * inverse));
          float cosTheta = dot(direction, vSunDirection);
          vec3 bT = vBetaR * rayleighPhase(cosTheta * 0.5 + 0.5) + vBetaM * hgPhase(cosTheta, mieDirectionalG);
          vec3 Lin = pow(vSunE * (bT / (vBetaR + vBetaM)) * (1.0 - Fex), vec3(1.5));
          Lin *= mix(vec3(1.0), pow(vSunE * (bT / (vBetaR + vBetaM)) * Fex, vec3(0.5)), clamp(pow(1.0 - vSunDirection.y, 5.0), 0.0, 1.0));
          vec3 L0 = vec3(0.1) * Fex;
          float sundisc = smoothstep(sunAngularDiameterCos - 0.00002, sunAngularDiameterCos + 0.00002, cosTheta);
          L0 += (vSunE * 19000.0 * Fex) * sundisc;
          vec3 col = (Lin + L0) * 0.04 + vec3(0.0, 0.0003, 0.00075);
          col *= brillo * 2.0;
          float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(col, colTema * lum * 2.2, mezclaTema);
          col = mix(col, colSuelo, smoothstep(0.0, -0.035, direction.y));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide, depthWrite: false, fog: false
    });
  }
