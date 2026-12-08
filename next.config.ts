import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // O sharp 0.35 guarda a libvips num pacote à parte (@img/sharp-libvips-*), que o
  // binário carrega direto do disco. O rastreio do build não enxerga esse vínculo
  // e a função na Vercel subia sem o .so ("libvips-cpp.so... cannot open shared
  // object file"): toda foto falhava. Aqui a biblioteca entra à força nas rotas
  // de API que tratam imagem.
  outputFileTracingIncludes: {
    "/api/**/*": ["./node_modules/@img/sharp-libvips-linux*/**/*", "./node_modules/@img/sharp-linux*/**/*"],
  },
};

export default nextConfig;
