document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('fissionCanvas');
    const ctx = canvas.getContext('2d');
    const massSlider = document.getElementById('massSlider');
    const densitySlider = document.getElementById('densitySlider');
    const valMassDisplay = document.getElementById('valMass');
    const valDensityDisplay = document.getElementById('valDensity');
    const btnFire = document.getElementById('btn-fire');
    const btnReset = document.getElementById('btn-reset');
    const reactorStatus = document.getElementById('reactor-status');
    const countNeutronsEl = document.getElementById('count-neutrons');
    const countFissionsEl = document.getElementById('count-fissions');
    const flashOverlay = document.getElementById('explosion-flash');
    const warningText = document.getElementById('warning-text');

    let nuclei = [];
    let neutrons = [];
    let fragments = [];
    let fissionsThisSecond = 0;
    let isExploded = false;
    let animationId;

    function resizeCanvas() {
        const container = canvas.parentElement;
        canvas.width = container.clientWidth;
        canvas.height = container.clientHeight;
        resetSimulation();
    }

    window.addEventListener('resize', resizeCanvas);

    class Nucleus {
        constructor(x, y, type) {
            this.x = x;
            this.y = y;
            this.bx = x;
            this.by = y;
            this.type = type; // 'U235' or 'U238'
            this.radius = type === 'U235' ? 9 : 10;
            this.active = true;
            this.jitter = 0.5;
        }

        draw() {
            if (!this.active) return;
            
            this.x = this.bx + (Math.random() - 0.5) * this.jitter;
            this.y = this.by + (Math.random() - 0.5) * this.jitter;

            const grad = ctx.createRadialGradient(this.x - 3, this.y - 3, 2, this.x, this.y, this.radius);
            
            if (this.type === 'U235') {
                grad.addColorStop(0, '#fff4cc');
                grad.addColorStop(1, '#ffcc00'); // Amarelo Físsil
                ctx.shadowColor = 'rgba(255, 204, 0, 0.4)';
            } else {
                grad.addColorStop(0, '#94a3b8');
                grad.addColorStop(1, '#334155'); // Cinza U-238 (Estável/Absorsor)
                ctx.shadowColor = 'rgba(0, 0, 0, 0.2)';
            }

            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
            ctx.fillStyle = grad;
            ctx.shadowBlur = this.type === 'U235' ? 10 : 0;
            ctx.fill();
            ctx.shadowBlur = 0;
        }
    }

    class Neutron {
        constructor(x, y, angle) {
            this.x = x;
            this.y = y;
            this.history = [];
            this.vx = Math.cos(angle) * 5;
            this.vy = Math.sin(angle) * 5;
            this.active = true;
        }

        update() {
            this.history.push({x: this.x, y: this.y});
            if (this.history.length > 6) this.history.shift();

            this.x += this.vx;
            this.y += this.vy;

            if (this.x < 0 || this.x > canvas.width || this.y < 0 || this.y > canvas.height) {
                this.active = false;
            }

            // Detecção de Impacto
            for (let n of nuclei) {
                if (n.active) {
                    const d = Math.hypot(this.x - n.x, this.y - n.y);
                    if (d < n.radius + 3) {
                        this.active = false; // O nêutron morre em ambos os casos
                        
                        if (n.type === 'U235') {
                            n.active = false; // Urânio 235 fissiona
                            this.fission(n.x, n.y);
                        } else {
                            // Urânio 238 absorve o nêutron (vira U-239 mas não explode)
                            // Apenas marcamos como colisão (podemos deixar o núcleo ativo ou não)
                            // Para fins didáticos, vamos deixar o nêutron simplesmente desaparecer.
                        }
                        break;
                    }
                }
            }
        }

        fission(x, y) {
            fissionsThisSecond++;
            for(let i=0; i<2; i++) {
                fragments.push(new Fragment(x, y));
            }
            const count = Math.random() < 0.4 ? 3 : 2;
            for(let i=0; i<count; i++) {
                const angle = Math.random() * Math.PI * 2;
                neutrons.push(new Neutron(x, y, angle));
            }
        }

        draw() {
            if (this.history.length > 2) {
                ctx.beginPath();
                ctx.moveTo(this.history[0].x, this.history[0].y);
                for(let h of this.history) ctx.lineTo(h.x, h.y);
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
                ctx.lineWidth = 1;
                ctx.stroke();
            }
            ctx.beginPath();
            ctx.arc(this.x, this.y, 2, 0, Math.PI * 2);
            ctx.fillStyle = '#fff';
            ctx.fill();
        }
    }

    class Fragment {
        constructor(x, y) {
            this.x = x;
            this.y = y;
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 4 + 2;
            this.vx = Math.cos(angle) * speed;
            this.vy = Math.sin(angle) * speed;
            this.life = 1.0;
            this.color = Math.random() < 0.5 ? '#ff4d00' : '#ff9d00';
        }
        update() {
            this.x += this.vx;
            this.y += this.vy;
            this.life -= 0.03;
        }
        draw() {
            ctx.globalAlpha = this.life;
            ctx.beginPath();
            ctx.arc(this.x, this.y, 4 * this.life, 0, Math.PI * 2);
            ctx.fillStyle = this.color;
            ctx.fill();
            ctx.globalAlpha = 1.0;
        }
    }

    function resetSimulation() {
        nuclei = [];
        neutrons = [];
        fragments = [];
        isExploded = false;
        fissionsThisSecond = 0;
        
        flashOverlay.style.opacity = '0';
        document.body.classList.remove('shake');
        reactorStatus.className = 'monitor-value safe';
        reactorStatus.textContent = 'ESTÁVEL';
        warningText.style.opacity = '0';
        
        const mass = parseInt(massSlider.value);
        const enrichment = parseInt(densitySlider.value); // Agora é proporção (%)
        valMassDisplay.textContent = mass;
        valDensityDisplay.textContent = enrichment + '%';

        // Distribuição ALEATÓRIA (não mais grade)
        for (let i = 0; i < mass; i++) {
            // Define o tipo baseado na probabilidade do enriquecimento
            const type = (Math.random() * 100) < enrichment ? 'U235' : 'U238';
            
            const x = Math.random() * (canvas.width - 40) + 20;
            const y = Math.random() * (canvas.height - 40) + 20;
            nuclei.push(new Nucleus(x, y, type));
        }
    }

    function explode() {
        if (isExploded) return;
        isExploded = true;
        
        document.body.classList.add('shake');
        flashOverlay.style.opacity = '1';
        warningText.textContent = "MASSA CRÍTICA ATINGIDA! EXPLOSÃO DETECTADA";
        warningText.style.opacity = '1';
        reactorStatus.textContent = "MELTDOWN!";
        reactorStatus.className = "monitor-value critical";

        setTimeout(() => {
            document.body.classList.remove('shake');
            setTimeout(() => {
                resetSimulation();
                animate();
            }, 1000);
        }, 2000);
    }

    function animate() {
        if (isExploded) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        nuclei.forEach(n => {
            n.jitter = 0.5 + (neutrons.length * 0.1);
            n.draw();
        });

        for (let i = fragments.length - 1; i >= 0; i--) {
            fragments[i].update();
            if (fragments[i].life <= 0) fragments.splice(i, 1);
            else fragments[i].draw();
        }

        for (let i = neutrons.length - 1; i >= 0; i--) {
            neutrons[i].update();
            if (neutrons[i].active) neutrons[i].draw();
            else neutrons.splice(i, 1);
        }

        // Monitoramento
        countNeutronsEl.textContent = neutrons.length;
        countFissionsEl.textContent = fissionsThisSecond;

        // Teste de Massa Crítica
        if (neutrons.length > 50) {
            explode();
        } else if (neutrons.length > 15) {
            reactorStatus.textContent = "CRÍTICO!";
            reactorStatus.className = "monitor-value critical";
        } else {
            reactorStatus.textContent = neutrons.length > 0 ? "REAGINDO..." : "ESTÁVEL";
            reactorStatus.className = "monitor-value safe";
        }

        if (Math.random() < 0.1) fissionsThisSecond = Math.max(0, fissionsThisSecond - 1);

        animationId = requestAnimationFrame(animate);
    }

    btnFire.addEventListener('click', () => {
        if (isExploded) return;
        neutrons.push(new Neutron(10, canvas.height/2, 0));
    });

    btnReset.addEventListener('click', resetSimulation);
    [massSlider, densitySlider].forEach(s => s.addEventListener('input', resetSimulation));

    resizeCanvas();
    animate();
});
