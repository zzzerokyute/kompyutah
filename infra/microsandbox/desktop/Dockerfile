FROM debian:bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive \
    DISPLAY=:99 \
    HOME=/root \
    LANG=C.UTF-8 \
    LC_ALL=C.UTF-8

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

COPY ensure-browser.sh /usr/local/bin/kompyutah-ensure-browser
COPY start-desktop.sh /usr/local/bin/start-desktop.sh

RUN chmod +x /usr/local/bin/kompyutah-ensure-browser /usr/local/bin/start-desktop.sh

EXPOSE 6080

CMD ["/usr/local/bin/start-desktop.sh"]
