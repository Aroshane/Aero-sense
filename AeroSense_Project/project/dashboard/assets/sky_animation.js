/* ─────────────────────────────────────────────────────────────────────────────
   AeroSense Sky Animation — sky_animation.js
   Synced with React CloudBackground.jsx (vertical-climbing drone behaviour).
   Drones launch from the bottom, ascend through three altitude sampling bands,
   hover to emit sensor-scan pulses & particle bursts, then reset from the bottom.
──────────────────────────────────────────────────────────────────────────────── */

document.addEventListener('DOMContentLoaded', () => {
    const initSky = () => {
        const skyCanvas = document.getElementById('sky-canvas');
        if (!skyCanvas) {
            setTimeout(initSky, 100);
            return;
        }

        const sCtx = skyCanvas.getContext('2d');

        // ── Resize ──────────────────────────────────────────────────────────────
        const resizeSkyCanvas = () => {
            skyCanvas.width  = window.innerWidth;
            skyCanvas.height = window.innerHeight;
        };
        resizeSkyCanvas();
        window.addEventListener('resize', resizeSkyCanvas);

        // ── Clouds ───────────────────────────────────────────────────────────────
        const skyClouds = [];
        const numSkyClouds = 8;
        for (let i = 0; i < numSkyClouds; i++) {
            skyClouds.push({
                x:       Math.random() * (window.innerWidth + 400) - 200,
                y:       Math.random() * (window.innerHeight * 0.55),
                scale:   0.6 + Math.random() * 1.2,
                speed:   0.10 + Math.random() * 0.18,
                opacity: 0.03 + Math.random() * 0.05,
                circles: Array.from({ length: 5 }, (_, idx) => ({
                    dx: (idx - 2) * (20 + Math.random() * 15),
                    dy: (Math.random() - 0.5) * 12,
                    r:  25 + Math.random() * 35
                }))
            });
        }

        // ── Altitude sampling bands (fraction of canvas height from top) ─────────
        const SAMPLE_BANDS = [0.65, 0.43, 0.22];

        // ── Brand colours ────────────────────────────────────────────────────────
        const COLORS = ['#ff5500', '#06b6d4', '#10b981', '#ff8833', '#a855f7'];

        // ── Drone factory ────────────────────────────────────────────────────────
        const makeDrone = (index, numTotal) => {
            const spread = skyCanvas.width * 0.72;
            const x = skyCanvas.width * 0.14 +
                      (index / Math.max(numTotal - 1, 1)) * spread;
            return {
                x,
                baseX:        x,
                y:            skyCanvas.height + 60 + Math.random() * 140,
                color:        COLORS[index % COLORS.length],
                scale:        0.42 + Math.random() * 0.46,
                propAngle:    Math.random() * Math.PI * 2,
                climbSpeed:   0.5 + Math.random() * 0.7,

                // State machine: 'climbing' | 'sampling'
                state:          'climbing',
                sampleTimer:    0,
                sampleDuration: 100 + Math.floor(Math.random() * 40),
                nextBandIdx:    0,

                // Scan pulse
                pulseRadius: 0,
                pulseAlpha:  0,

                // Lateral sine drift while climbing
                driftPhase: Math.random() * Math.PI * 2,
                driftAmp:   8 + Math.random() * 10,
                driftSpeed: 0.014 + Math.random() * 0.014,

                // Upward trail
                trail:       [],
                trailMaxLen: 24,
            };
        };

        const numSkyDrones = 5;
        const skyDrones = Array.from(
            { length: numSkyDrones },
            (_, i) => makeDrone(i, numSkyDrones)
        );

        // ── Particles ────────────────────────────────────────────────────────────
        const particles = [];
        const emitParticle = (d) => {
            if (Math.random() > 0.28) return;
            particles.push({
                x:     d.x + (Math.random() - 0.5) * 32,
                y:     d.y,
                vx:    (Math.random() - 0.5) * 0.9,
                vy:    -(0.3 + Math.random() * 0.7),
                alpha: 0.75,
                r:     1.5 + Math.random() * 2,
                color: Math.random() > 0.5 ? '#ff8833' : '#06b6d4',
                life:  90 + Math.random() * 40
            });
        };

        // ── Draw drone body ──────────────────────────────────────────────────────
        const drawSkyDrone = (ctx, d, time) => {
            ctx.save();
            ctx.translate(d.x, d.y);
            ctx.scale(d.scale, d.scale);

            d.propAngle += 0.45;

            // Arms
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth   = 4;
            ctx.beginPath();
            ctx.moveTo(-30, -18); ctx.lineTo(30,  18);
            ctx.moveTo( 30, -18); ctx.lineTo(-30, 18);
            ctx.stroke();

            // Motors + propellers
            [{ x: -30, y: -18 }, { x: 30, y: -18 },
             { x: -30, y:  18 }, { x: 30, y:  18 }].forEach(p => {
                ctx.fillStyle = '#475569';
                ctx.beginPath();
                ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
                ctx.fill();

                ctx.strokeStyle = 'rgba(255,255,255,0.55)';
                ctx.lineWidth   = 2.5;
                ctx.beginPath();
                const px = Math.cos(d.propAngle) * 15;
                const py = Math.sin(d.propAngle) * 4;
                ctx.moveTo(p.x - px, p.y - py);
                ctx.lineTo(p.x + px, p.y + py);
                ctx.stroke();
            });

            // Body
            ctx.fillStyle = '#0f172a';
            ctx.beginPath();
            ctx.roundRect(-15, -6, 30, 12, 4);
            ctx.fill();

            // Canopy dome
            ctx.fillStyle = d.color;
            ctx.beginPath();
            ctx.arc(0, -3, 10, 0, Math.PI, true);
            ctx.fill();

            // Sensor payload pod
            ctx.fillStyle = '#334155';
            ctx.beginPath();
            ctx.roundRect(-5, 6, 10, 10, 3);
            ctx.fill();

            // Sensor lens – pulses orange while sampling
            ctx.fillStyle = d.state === 'sampling'
                ? `rgba(255,85,0,${0.55 + 0.45 * Math.sin(time / 6)})`
                : '#64748b';
            ctx.beginPath();
            ctx.arc(0, 11, 3, 0, Math.PI * 2);
            ctx.fill();

            // Beacon
            const flash = Math.floor(time / 200) % 2 === 0;
            if (flash) {
                ctx.fillStyle = '#ef4444';
                ctx.beginPath();
                ctx.arc(0, -14, 3, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = 'rgba(239,68,68,0.3)';
                ctx.beginPath();
                ctx.arc(0, -14, 8, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.restore();
        };

        // ── Sensor-scan rings ────────────────────────────────────────────────────
        const drawScanPulse = (ctx, d) => {
            if (d.state !== 'sampling' || d.pulseRadius <= 0) return;
            ctx.save();

            ctx.strokeStyle = `rgba(255,136,51,${d.pulseAlpha})`;
            ctx.lineWidth   = 1.6;
            ctx.beginPath();
            ctx.arc(d.x, d.y, d.pulseRadius, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = `rgba(6,182,212,${d.pulseAlpha * 0.65})`;
            ctx.lineWidth   = 1;
            ctx.beginPath();
            ctx.arc(d.x, d.y, d.pulseRadius * 0.52, 0, Math.PI * 2);
            ctx.stroke();

            ctx.restore();
        };

        // ── Upward data-stream trail ─────────────────────────────────────────────
        const drawTrail = (ctx, d) => {
            if (d.trail.length < 2) return;
            for (let i = 1; i < d.trail.length; i++) {
                const t = i / d.trail.length;
                ctx.strokeStyle = `rgba(255,85,0,${t * 0.22})`;
                ctx.lineWidth   = 1.4 * t;
                ctx.beginPath();
                ctx.moveTo(d.trail[i - 1].x, d.trail[i - 1].y);
                ctx.lineTo(d.trail[i].x,     d.trail[i].y);
                ctx.stroke();
            }
        };

        // ── Main animation loop ──────────────────────────────────────────────────
        let skyFrame = 0;
        const animateSky = () => {
            skyFrame++;
            sCtx.clearRect(0, 0, skyCanvas.width, skyCanvas.height);

            // Sun glow
            const sunX = skyCanvas.width - 160;
            const sunY = 130;
            const sunGlow = sCtx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 180);
            sunGlow.addColorStop(0,   'rgba(255,253,220,0.20)');
            sunGlow.addColorStop(0.2, 'rgba(255,136, 51,0.08)');
            sunGlow.addColorStop(0.5, 'rgba(255, 85,  0,0.02)');
            sunGlow.addColorStop(1,   'rgba(255,255,255,0)');
            sCtx.fillStyle = sunGlow;
            sCtx.beginPath();
            sCtx.arc(sunX, sunY, 180, 0, Math.PI * 2);
            sCtx.fill();
            sCtx.fillStyle = 'rgba(255,253,220,0.35)';
            sCtx.beginPath();
            sCtx.arc(sunX, sunY, 55, 0, Math.PI * 2);
            sCtx.fill();

            // Clouds
            skyClouds.forEach(c => {
                c.circles.forEach(circle => {
                    const cx = c.x + circle.dx * c.scale;
                    const cy = c.y + circle.dy * c.scale;
                    const r  = circle.r * c.scale;
                    const g  = sCtx.createRadialGradient(cx, cy, 0, cx, cy, r);
                    g.addColorStop(0,   `rgba(255,255,255,${c.opacity})`);
                    g.addColorStop(0.4, `rgba(255,255,255,${c.opacity * 0.95})`);
                    g.addColorStop(0.8, `rgba(240,244,250,${c.opacity * 0.8})`);
                    g.addColorStop(1,   'rgba(255,255,255,0)');
                    sCtx.fillStyle = g;
                    sCtx.beginPath();
                    sCtx.arc(cx, cy, r, 0, Math.PI * 2);
                    sCtx.fill();
                });
                c.x += c.speed;
                if (c.x > skyCanvas.width + 300) {
                    c.x = -300;
                    c.y = Math.random() * (skyCanvas.height * 0.55);
                }
            });

            // Drones
            skyDrones.forEach((d, idx) => {
                if (d.state === 'climbing') {
                    // Lateral drift
                    d.x = d.baseX + Math.sin(skyFrame * d.driftSpeed + d.driftPhase) * d.driftAmp;
                    // Ascend
                    d.y -= d.climbSpeed;
                    // Trail
                    d.trail.push({ x: d.x, y: d.y });
                    if (d.trail.length > d.trailMaxLen) d.trail.shift();

                    // Reached next sampling band?
                    if (d.nextBandIdx < SAMPLE_BANDS.length) {
                        const bandY = skyCanvas.height * SAMPLE_BANDS[d.nextBandIdx];
                        if (d.y <= bandY) {
                            d.state       = 'sampling';
                            d.sampleTimer = 0;
                            d.pulseRadius = 0;
                            d.pulseAlpha  = 0;
                            d.nextBandIdx++;
                        }
                    }

                    // Exit top → reset
                    if (d.y < -80) {
                        const fresh = makeDrone(idx, numSkyDrones);
                        Object.assign(d, fresh);
                    }

                } else if (d.state === 'sampling') {
                    d.sampleTimer++;
                    // Pulse expand
                    d.pulseRadius += 1.6;
                    d.pulseAlpha   = Math.max(0, 0.75 - d.pulseRadius / 170);
                    // Gentle hover oscillation
                    d.y += Math.sin(skyFrame * 0.07) * 0.35;
                    // Emit particles
                    emitParticle(d);

                    if (d.sampleTimer >= d.sampleDuration) {
                        d.state       = 'climbing';
                        d.sampleTimer = 0;
                        d.pulseRadius = 0;
                    }
                }

                drawTrail(sCtx, d);
                drawScanPulse(sCtx, d);
                drawSkyDrone(sCtx, d, skyFrame * 16);
            });

            // Particles
            for (let i = particles.length - 1; i >= 0; i--) {
                const p = particles[i];
                p.x    += p.vx;
                p.y    += p.vy;
                p.alpha -= 0.011;
                p.life--;
                if (p.life <= 0 || p.alpha <= 0) { particles.splice(i, 1); continue; }
                sCtx.globalAlpha = p.alpha;
                sCtx.fillStyle   = p.color;
                sCtx.beginPath();
                sCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                sCtx.fill();
                sCtx.globalAlpha = 1;
            }

            requestAnimationFrame(animateSky);
        };

        animateSky();
    };

    initSky();
});
