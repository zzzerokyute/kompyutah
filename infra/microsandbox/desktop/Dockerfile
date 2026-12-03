FROM debian:bookworm-slim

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
    AGENT_BROWSER_NO_XVFB=1 \
    QT_QUICK_BACKEND=software \
    QT_QPA_PLATFORM=xcb \
    LIBGL_ALWAYS_SOFTWARE=1 \
    MISE_DATA_DIR=/home/agent/.local/share/mise \
    MISE_CONFIG_DIR=/home/agent/.config/mise \
    MISE_CACHE_DIR=/home/agent/.cache/mise \
    MISE_YES=1 \
    PATH=/home/agent/.local/share/mise/shims:/home/agent/.local/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    fonts-liberation \
    novnc \
    openbox \
    procps \
    python3 \
    scrot \
    websockify \
    x11vnc \
    xvfb \
    xz-utils \
  && rm -rf /var/lib/apt/lists/*

RUN set -eux; \
  arch="$(dpkg --print-architecture)"; \
  test "$arch" = "amd64"; \
  curl -fsSL "https://nodejs.org/dist/v22.21.1/node-v22.21.1-linux-x64.tar.xz" -o /tmp/node.tar.xz; \
  tar -xJf /tmp/node.tar.xz -C /usr/local --strip-components=1; \
  rm /tmp/node.tar.xz; \
  node --version; \
  curl -fsSL "https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb" -o /tmp/chrome.deb; \
  apt-get update; \
  apt-get install -y --no-install-recommends /tmp/chrome.deb; \
  rm -f /tmp/chrome.deb; \
  rm -rf /var/lib/apt/lists/*; \
  ln -sf /usr/bin/google-chrome-stable /usr/local/bin/kompyutah-chrome; \
  kompyutah-chrome --version

RUN apt-get update && apt-get install -y --no-install-recommends \
    at-spi2-core \
    dbus \
    dbus-x11 \
    git \
    gsettings-desktop-schemas \
    imagemagick \
    jq \
    pcmanfm \
    python3-pil \
    x11-xserver-utils \
    xdotool \
    xfce4-terminal \
    xterm \
  && rm -rf /var/lib/apt/lists/*

ARG AGENT_BROWSER_VERSION=latest
ARG AGENT_DESKTOP_VERSION=v1.3.1

RUN set -eux; \
  arch="$(dpkg --print-architecture)"; \
  case "$arch" in \
    amd64) ab_arch="x64"; ad_target="x86_64-unknown-linux-gnu" ;; \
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
  rm -rf "$tmpdir"; \
  agent-browser --version; \
  agent-desktop --version

RUN set -eux; \
  mkdir -p \
    /home/agent/workspace \
    /home/agent/notes \
    /home/agent/.config/openbox \
    /home/agent/.config/chromium \
    /home/agent/.config/mise \
    /home/agent/.local/share/mise \
    /home/agent/.local/bin \
    /home/agent/.cache/mise \
    /tmp/runtime-agent; \
  chmod 700 /tmp/runtime-agent

COPY mise/config.toml /home/agent/.config/mise/config.toml

RUN set -eux; \
  curl -fsSL https://mise.run | sh; \
  install -m 0755 /home/agent/.local/bin/mise /usr/local/bin/mise; \
  mise --version; \
  mise trust /home/agent/.config/mise/config.toml; \
  mise install; \
  mise reshim; \
  node --version; \
  pnpm --version; \
  bun --version; \
  glow --version; \
  uv --version; \
  rg --version

COPY ensure-browser.sh /usr/local/bin/kompyutah-ensure-browser
COPY start-desktop.sh /usr/local/bin/start-desktop.sh

RUN chmod +x /usr/local/bin/kompyutah-ensure-browser /usr/local/bin/start-desktop.sh

EXPOSE 6080

CMD ["/usr/local/bin/start-desktop.sh"]
