document.addEventListener("DOMContentLoaded", () => {
  // ==========================================
  // 1. THEME SWITCHER (DARK / LIGHT MODE)
  // ==========================================
  const themeToggle = document.getElementById("theme-toggle");
  const htmlElement = document.documentElement;

  // Check saved theme or fallback to dark mode (default)
  const savedTheme = localStorage.getItem("portfolio-theme") || "dark";
  htmlElement.setAttribute("data-theme", savedTheme);

  themeToggle.addEventListener("click", () => {
    const currentTheme = htmlElement.getAttribute("data-theme");
    const newTheme = currentTheme === "dark" ? "light" : "dark";
    htmlElement.setAttribute("data-theme", newTheme);
    localStorage.setItem("portfolio-theme", newTheme);
    
    // Re-initialize particles to update their color mapping immediately
    if (window.initCanvasParticles) {
      window.initCanvasParticles();
    }
  });

  // ==========================================
  // 2. CANVAS PARTICLES BACKDROP
  // ==========================================
  const canvas = document.getElementById("canvas-particles");
  const ctx = canvas.getContext("2d");
  
  let particles = [];
  let animationId = null;
  const particleCount = window.innerWidth < 768 ? 25 : 60; // Fewer particles on mobile for speed
  let connectionDistance = 110;
  let mouse = { x: null, y: null, radius: 100 };

  // Track mouse coordinates
  window.addEventListener("mousemove", (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });

  window.addEventListener("mouseout", () => {
    mouse.x = null;
    mouse.y = null;
  });

  class Particle {
    constructor() {
      this.x = Math.random() * canvas.width;
      this.y = Math.random() * canvas.height;
      this.vx = (Math.random() - 0.5) * 0.4;
      this.vy = (Math.random() - 0.5) * 0.4;
      this.radius = Math.random() * 2.5 + 1;
    }

    update() {
      // Keep inside bounds
      if (this.x < 0 || this.x > canvas.width) this.vx *= -1;
      if (this.y < 0 || this.y > canvas.height) this.vy *= -1;

      this.x += this.vx;
      this.y += this.vy;

      // Mouse interactive push
      if (mouse.x !== null && mouse.y !== null) {
        const dx = this.x - mouse.x;
        const dy = this.y - mouse.y;
        const dist = Math.hypot(dx, dy);
        if (dist < mouse.radius) {
          const force = (mouse.radius - dist) / mouse.radius;
          this.x += (dx / dist) * force * 1.5;
          this.y += (dy / dist) * force * 1.5;
        }
      }
    }

    draw(color) {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
  }

  window.initCanvasParticles = function() {
    // Stop old loop
    if (animationId) cancelAnimationFrame(animationId);
    
    // Set size
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    particles = [];
    for (let i = 0; i < particleCount; i++) {
      particles.push(new Particle());
    }

    // Resolve color matching the current mode
    const computedStyles = getComputedStyle(document.documentElement);
    const particleColor = computedStyles.getPropertyValue("--text-muted").trim() || "rgba(107, 114, 128, 0.4)";
    const lineColor = computedStyles.getPropertyValue("--accent-cyan").trim() || "#06b6d4";

    function animate() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Update & Draw
      particles.forEach(p => {
        p.update();
        p.draw(particleColor);
      });

      // Connect lines
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.hypot(dx, dy);

          if (dist < connectionDistance) {
            const alpha = (1 - dist / connectionDistance) * 0.15;
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = lineColor.startsWith("#") 
              ? hexToRgba(lineColor, alpha) 
              : lineColor; // fallback if computed style gives rgba/hsla
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
        }
      }

      animationId = requestAnimationFrame(animate);
    }

    animate();
  };

  // Helper to convert hex strings to translucent rgba
  function hexToRgba(hex, alpha) {
    let r = 0, g = 0, b = 0;
    if (hex.length === 4) {
      r = parseInt(hex[1] + hex[1], 16);
      g = parseInt(hex[2] + hex[2], 16);
      b = parseInt(hex[3] + hex[3], 16);
    } else if (hex.length === 7) {
      r = parseInt(hex.substring(1, 3), 16);
      g = parseInt(hex.substring(3, 5), 16);
      b = parseInt(hex.substring(5, 7), 16);
    }
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  // Initialize particles
  window.initCanvasParticles();

  // Resize listener
  let resizeTimeout;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimeout);
    resizeTimeout = setTimeout(() => {
      window.initCanvasParticles();
    }, 150);
  });

  // ==========================================
  // 3. TYPING EFFECT
  // ==========================================
  const typingTextEl = document.getElementById("typing-text");
  const words = ["AI & ML Student", "Python Developer", "Software Testing Enthusiast"];
  let wordIndex = 0;
  let charIndex = 0;
  let isDeleting = false;
  let typeSpeed = 100;

  function type() {
    const currentWord = words[wordIndex];
    
    if (isDeleting) {
      typingTextEl.textContent = currentWord.substring(0, charIndex - 1);
      charIndex--;
      typeSpeed = 40; // faster deleting
    } else {
      typingTextEl.textContent = currentWord.substring(0, charIndex + 1);
      charIndex++;
      typeSpeed = 100; // standard typing
    }

    // Finished typing a word
    if (!isDeleting && charIndex === currentWord.length) {
      isDeleting = true;
      typeSpeed = 1500; // Pause at end of word
    } else if (isDeleting && charIndex === 0) {
      isDeleting = false;
      wordIndex = (wordIndex + 1) % words.length;
      typeSpeed = 300; // pause before next word
    }

    setTimeout(type, typeSpeed);
  }

  if (typingTextEl) {
    setTimeout(type, 1000);
  }

  // ==========================================
  // 4. MOBILE HAMBURGER NAVIGATION
  // ==========================================
  const hamburger = document.getElementById("hamburger");
  const navMenu = document.getElementById("nav-menu");
  const navLinks = document.querySelectorAll(".nav-link");

  hamburger.addEventListener("click", () => {
    navMenu.classList.toggle("active");
    // Switch between hamburger and close icon
    const icon = hamburger.querySelector("i");
    if (navMenu.classList.contains("active")) {
      icon.className = "bx bx-x";
    } else {
      icon.className = "bx bx-menu";
    }
  });

  // Close nav menu when clicking a link
  navLinks.forEach(link => {
    link.addEventListener("click", () => {
      navMenu.classList.remove("active");
      hamburger.querySelector("i").className = "bx bx-menu";
    });
  });

  // Close nav menu when clicking outside
  document.addEventListener("click", (e) => {
    if (!hamburger.contains(e.target) && !navMenu.contains(e.target) && navMenu.classList.contains("active")) {
      navMenu.classList.remove("active");
      hamburger.querySelector("i").className = "bx bx-menu";
    }
  });

  // Header background on scroll
  const header = document.getElementById("header");
  window.addEventListener("scroll", () => {
    if (window.scrollY > 50) {
      header.classList.add("scrolled");
    } else {
      header.classList.remove("scrolled");
    }
  });

  // ==========================================
  // 5. SCROLL SPY (ACTIVE NAV LINK HIGHLIGHT)
  // ==========================================
  const sections = document.querySelectorAll("section[id]");
  
  function scrollSpy() {
    const scrollPosition = window.scrollY + 150; // offset for sticky header

    sections.forEach(section => {
      const top = section.offsetTop;
      const height = section.offsetHeight;
      const id = section.getAttribute("id");

      if (scrollPosition >= top && scrollPosition < top + height) {
        navLinks.forEach(link => {
          link.classList.remove("active");
          if (link.getAttribute("href") === `#${id}`) {
            link.classList.add("active");
          }
        });
      }
    });
  }

  window.addEventListener("scroll", scrollSpy);

  // ==========================================
  // 6. SCROLL REVEAL & SKILLS PROGRESS ANIMATION
  // ==========================================
  const revealElements = document.querySelectorAll(".reveal-element");
  const skillProgressBars = document.querySelectorAll(".skill-progress");

  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add("revealed");
        
        // If it's a skill card, trigger progress bar animation
        const progressBar = entry.target.querySelector(".skill-progress");
        if (progressBar) {
          const val = progressBar.getAttribute("data-progress");
          progressBar.style.width = `${val}%`;
        }
        
        revealObserver.unobserve(entry.target); // Animates only once
      }
    });
  }, {
    threshold: 0.1,
    rootMargin: "0px 0px -50px 0px"
  });

  revealElements.forEach(el => revealObserver.observe(el));

  // ==========================================
  // 7. CONTACT FORM VALIDATION
  // ==========================================
  const contactForm = document.getElementById("contactForm");
  const formSuccessAlert = document.getElementById("formSuccessAlert");

  if (contactForm) {
    contactForm.addEventListener("submit", (e) => {
      e.preventDefault();
      
      let isValid = true;
      const inputs = contactForm.querySelectorAll(".form-control");
      
      inputs.forEach(input => {
        const parent = input.parentElement;
        parent.classList.remove("error");

        // Validate text input
        if (input.hasAttribute("required") && !input.value.trim()) {
          parent.classList.add("error");
          isValid = false;
        }

        // Validate Email
        if (input.type === "email" && input.value.trim()) {
          const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
          if (!emailPattern.test(input.value.trim())) {
            parent.classList.add("error");
            isValid = false;
          }
        }
      });

      if (isValid) {
        // Form is fully validated, simulate message dispatch
        formSuccessAlert.style.display = "flex";
        formSuccessAlert.classList.add("success");
        contactForm.reset();

        // Clear alert after 5 seconds
        setTimeout(() => {
          formSuccessAlert.style.display = "none";
          formSuccessAlert.classList.remove("success");
        }, 5000);
      }
    });
  }

  // ==========================================
  // 8. SCROLL-TO-TOP FAB
  // ==========================================
  const scrollTopBtn = document.getElementById("scroll-to-top");
  
  window.addEventListener("scroll", () => {
    if (window.scrollY > 400) {
      scrollTopBtn.classList.add("visible");
    } else {
      scrollTopBtn.classList.remove("visible");
    }
  });

  scrollTopBtn.addEventListener("click", () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  });
});
