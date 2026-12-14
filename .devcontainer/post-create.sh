#!/bin/sh
set -eu

sudo corepack enable
npm install --global bun
pnpm install

wait_for_docker() {
  for _ in $(seq 1 30); do
    docker info >/dev/null 2>&1 && return 0
    sleep 2
  done
  return 1
}

if ! wait_for_docker; then
  sudo update-alternatives --set iptables /usr/sbin/iptables-nft
  sudo update-alternatives --set ip6tables /usr/sbin/ip6tables-nft
  /usr/local/share/docker-init.sh true
  wait_for_docker
fi

pnpm setup:dev
