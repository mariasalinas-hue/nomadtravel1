// Marca Nomad Travel Society.
// ⚠️ PROVISIONAL: el repositorio no contiene el archivo del logo oficial
// (public/README-IMAGES.md lo marca como pendiente). Este monograma es un
// sustituto temporal; para usar el oficial basta con colocar
// mobile/public/brand/logo.svg y cambiar <NomadMark/> por <img src="brand/logo.svg">.
import React from 'react';

export function NomadMark({ size = 32, className }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Nomad Travel Society" role="img">
      <rect width="64" height="64" rx="16" fill="#2E442A" />
      <path d="M19 45V19h4.2l17.6 18.4V19H45v26h-4.2L23.2 26.6V45H19z" fill="#fff" />
    </svg>
  );
}

export function NomadWordmark({ className }) {
  return (
    <div className={className}>
      <div className="text-[15px] font-bold tracking-[0.22em] text-nomad leading-none">NOMAD</div>
      <div className="text-[9px] font-medium tracking-[0.32em] text-ink-3 mt-1 leading-none">TRAVEL SOCIETY</div>
    </div>
  );
}
