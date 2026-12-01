FROM ubuntu:24.04

ARG AGENT_BROWSER_VERSION=latest
ARG AGENT_DESKTOP_VERSION=v1.3.1

ENV DEBIAN_FRONTEND=noninteractive \
    DISPLAY=:99 \
    HOME=/home/agent \
    LANG=C.UTF-8 \
    LC_ALL=C.UTF-8 \
    XDG_RUNTIME_DIR=/tmp/runtime-agent \
    ACCESSIBILITY_ENABLED=1 \
    GTK_MODULES=gail:atk-bridge \
    QT_ACCESSIBILITY=1 \
    NO_AT_BRIDGE=0 \
    AGENT_BROWSER_NO_XVFB=1

RUN apt-get update && apt-get install -y --no-install-recommends \
    at-spi2-core \
    ca-certificates \
    curl \
    dbus \
    dbus-x11 \
    fonts-dejavu-core \
    fonts-liberation \
    fonts-noto-color-emoji \
    git \
    gsettings-desktop-schemas \
    imagemagick \
    jq \
    libasound2t64 \
    libatk-bridge2.0-0t64 \
    libatk1.0-0t64 \
    libcairo2 \
    libcups2t64 \
    libdrm2 \
    libgbm1 \
    libglib2.0-bin \
    libnspr4 \
    libnss3 \
    libpango-1.0-0 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxkbcommon0 \
    libxrandr2 \
    libxshmfence1 \
    novnc \
    openbox \
    procps \
    python3 \
    scrot \
    tar \
    unzip \
    websockify \
    x11vnc \
    xdotool \
    xterm \
    xvfb \
    xz-utils \
  && rm -rf /var/lib/apt/lists/*

RUN set -eux; \
  arch="$(dpkg --print-architecture)"; \
  case "$arch" in \
    amd64) ab_arch="x64"; ad_target="x86_64-unknown-linux-gnu" ;; \
    arm64) ab_arch="arm64"; ad_target="aarch64-unknown-linux-gnu" ;; \
    *) echo "Unsupported architecture: $arch" >&2; exit 1 ;; \
  esac; \
  if [ "$AGENT_BROWSER_VERSION" = "latest" ]; then \
    ab_url="https://github.com/vercel-labs/agent-browser/releases/latest/download/agent-browser-linux-${ab_arch}"; \
  else \
    ab_url="https://github.com/vercel-labs/agent-browser/releases/download/${AGENT_BROWSER_VERSION}/agent-browser-linux-${ab_arch}"; \
  fi; \
  curl -fsSL "$ab_url" -o /usr/local/bin/agent-browser; \
  chmod +x /usr/local/bin/agent-browser; \
  tmpdir="$(mktemp -d)"; \
  ad_url="https://github.com/vercel-labs/agent-desktop/releases/download/${AGENT_DESKTOP_VERSION}/agent-desktop-${AGENT_DESKTOP_VERSION}-${ad_target}.tar.gz"; \
  curl -fsSL "$ad_url" -o "$tmpdir/agent-desktop.tar.gz"; \
  mkdir -p "$tmpdir/extract"; \
  tar -xzf "$tmpdir/agent-desktop.tar.gz" -C "$tmpdir/extract"; \
  find "$tmpdir/extract" -type f \( -perm -0100 -o -name 'agent-desktop*' \) -exec install -m 0755 {} /usr/local/bin/ \;; \
  test -x /usr/local/bin/agent-desktop; \
  rm -rf "$tmpdir"

RUN useradd -m -s /bin/bash agent \
  && mkdir -p /home/agent/workspace /home/agent/notes /home/agent/.config/openbox /home/agent/.config/chromium \
  && printf '\n[ -f /tmp/kompyutah-session.env ] && . /tmp/kompyutah-session.env\n' >> /home/agent/.bashrc \
  && chown -R agent:agent /home/agent

RUN set -eux; \
  su - agent -c "/usr/local/bin/agent-browser install"; \
  chrome_bin="$(find /home/agent/.agent-browser/browsers -type f -name chrome ! -path '*headless*' | head -n 1)"; \
  test -n "$chrome_bin"; \
  test -x "$chrome_bin"; \
  ln -sf "$chrome_bin" /usr/local/bin/kompyutah-chrome; \
  /usr/local/bin/agent-browser --version; \
  /usr/local/bin/agent-desktop --version; \
  /usr/local/bin/kompyutah-chrome --version

COPY ensure-browser.sh /usr/local/bin/kompyutah-ensure-browser
COPY start-desktop.sh /usr/local/bin/start-desktop.sh
RUN chmod +x /usr/local/bin/kompyutah-ensure-browser /usr/local/bin/start-desktop.sh

USER agent
WORKDIR /home/agent/workspace

EXPOSE 6080

CMD ["/usr/local/bin/start-desktop.sh"]
