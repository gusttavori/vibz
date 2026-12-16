'use client';

import React from 'react';
import Link from 'next/link';
import { FaInstagram } from 'react-icons/fa';
import InstallAppButton from './InstallAppButton';
import styles from './Footer.module.css';

const Footer = () => {
  return (
    <footer className={styles.footerWrapper}>
      <div className={styles.container}>
        {/* Área Principal: Marca e Colunas de Navegação */}
        <div className={styles.mainContent}>
          {/* Coluna Esquerda: Marca e App */}
          <div className={styles.brandColumn}>
            <div className={styles.brand}>
              <Link href="/" className={styles.logoLink} aria-label="Página inicial da Vibz">
                <img
                  src="/img/vibe_site.png"
                  alt="Vibz"
                  className={styles.footerLogo}
                />
              </Link>
              <p className={styles.brandDescription}>
                A principal agenda cultural de Vitória da Conquista e região.
                Descubra shows, festas, congressos e experiências únicas em um só lugar.
              </p>
              <div className={styles.installArea}>
                <InstallAppButton />
              </div>
            </div>
          </div>

          {/* Coluna Direita: Links */}
          <div className={styles.navColumn}>
            <div className={styles.navGroup}>
              <span className={styles.navTitle}>Vibz</span>
              <Link href="/" className={styles.link}>
                Início
              </Link>
              <Link href="/eventos" className={styles.link}>
                Explorar Eventos
              </Link>
              <Link href="/sobre" className={styles.link}>
                Sobre nós
              </Link>
            </div>

            <div className={styles.navGroup}>
              <span className={styles.navTitle}>Para Produtores</span>
              <a
                href="https://www.instagram.com/vibzeventos/"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.link}
              >
                Anuncie seu Evento
              </a>
              <Link href="/dashboard" className={styles.link}>
                Painel do Produtor
              </Link>
            </div>

            <div className={styles.navGroup}>
              <span className={styles.navTitle}>Políticas</span>
              <Link href="/termos" className={styles.link}>
                Termos de Uso
              </Link>
              <Link href="/politica" className={styles.link}>
                Política de Privacidade
              </Link>
            </div>
          </div>
        </div>

        {/* Barra Inferior: Copyright e Redes Sociais */}
        <div className={styles.bottomBar}>
          <p className={styles.copyright}>
            Vibz Eventos © {new Date().getFullYear()} — Todos os direitos reservados.
          </p>
          <div className={styles.socialIcons}>
            <a
              href="https://www.instagram.com/vibzeventos/"
              target="_blank"
              rel="noopener noreferrer"
              className={styles.socialIcon}
              aria-label="Instagram oficial da Vibz"
            >
              <FaInstagram />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;