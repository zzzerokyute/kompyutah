FROM debian:bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive \
    DISPLAY=:99 \
    HOME=/home/agent \
    LANG=C.UTF-8 \
    LC_ALL=C.UTF-8

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    chromium \
    curl \
    dbus-x11 \
    fonts-dejavu-core \
    fonts-noto-color-emoji \
    git \
    imagemagick \
    jq \
    novnc \
    openbox \
    procps \
    python3 \
    scrot \
    websockify \
    x11vnc \
    xdotool \
    xterm \
    xvfb \
  && rm -rf /var/lib/apt/lists/*

RUN useradd -m -s /bin/bash agent \
  && mkdir -p /home/agent/workspace /home/agent/notes /home/agent/.config/openbox \
  && chown -R agent:agent /home/agent

COPY start-desktop.sh /usr/local/bin/start-desktop.sh
RUN chmod +x /usr/local/bin/start-desktop.sh

USER agent
WORKDIR /home/agent/workspace

EXPOSE 6080

CMD ["/usr/local/bin/start-desktop.sh"]
