'use client';

import React from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import Link from 'next/link';
import { FaArrowRight, FaStar, FaHeart, FaMapMarkerAlt } from 'react-icons/fa';
import styles from './Sobre.module.css';

export default function Sobre() {
  return (
    <div className={styles.pageWrapper}>
      <Header />

      <main id="conteudo-principal" className={styles.main} tabIndex="-1">
        {/* HERO SECTION */}
        <section className={styles.hero}>
          <div className={styles.heroBackground} aria-hidden="true" />
          <div className={styles.overlay} aria-hidden="true" />

          <div className={styles.heroContent}>
            <span className={styles.topBadge}>Vitória da Conquista • BA</span>
            <h1 className={styles.heroTitle}>A pulsação cultural da cidade.</h1>
            <p className={styles.heroSubtitle}>
              Nascemos para conectar pessoas a experiências únicas, transformando o entretenimento e a cultura em um pilar de acesso para todos.
            </p>
          </div>
        </section>

        {/* SEÇÃO 1: CURADORIA */}
        <section className={styles.contentSection} aria-labelledby="sec-curadoria">
          <div className={styles.container}>
            <div className={styles.gridSplit}>
              <div className={styles.imageBox}>
                <img
                  src="https://images.unsplash.com/photo-1544531586-fde5298cdd40?q=80&w=1000&auto=format&fit=crop"
                  alt="Bastidores e Produção"
                  className={styles.sectionImg}
                />
                <div className={styles.imgFloatingBadge}>
                  <FaStar size={13} aria-hidden="true" />
                  <span>Curadoria Vibz</span>
                </div>
              </div>

              <div className={styles.textBox}>
                <span className={styles.eyebrow}>Para Produtores</span>
                <h2 id="sec-curadoria">Sua vitrine, nossa curadoria.</h2>
                <p>
                  Mais do que um guia, a <strong>Vibz</strong> é um selo de qualidade. Atuamos de forma estratégica para que os melhores eventos de Vitória da Conquista e região alcancem o público certo.
                </p>
                <p>
                  Não somos apenas uma lista; somos o canal onde o produtor encontra visibilidade e o público encontra confiança. Selecionamos cada experiência com o rigor que a nossa cena cultural merece.
                </p>
                <a
                  href="https://www.instagram.com/vibzeventos/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.textLink}
                >
                  <span>Falar com a equipe</span>
                  <FaArrowRight size={13} aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* SEÇÃO 2: PÚBLICO */}
        <section
          className={`${styles.contentSection} ${styles.sectionSubtle}`}
          aria-labelledby="sec-publico"
        >
          <div className={styles.container}>
            <div className={`${styles.gridSplit} ${styles.reverseMobile}`}>
              <div className={styles.textBox}>
                <span className={styles.eyebrow}>Para o Público</span>
                <h2 id="sec-publico">Viva momentos inesquecíveis.</h2>
                <p>
                  Onde você vai hoje? A resposta está aqui. Nossa missão é facilitar o acesso à cultura e ao lazer, reunindo em um só lugar tudo o que está acontecendo de relevante na cidade.
                </p>
                <p>
                  Com uma interface intuitiva, a Vibz permite que você explore a agenda da cidade e seja direcionado para os canais oficiais de venda de forma rápida e segura.
                </p>

                <div className={styles.featuresRow}>
                  <div className={styles.featureMini}>
                    <span className={styles.featureIconBox} aria-hidden="true">
                      <FaHeart size={15} />
                    </span>
                    <span>Feito por quem ama a cidade</span>
                  </div>

                  <div className={styles.featureMini}>
                    <span className={styles.featureIconBox} aria-hidden="true">
                      <FaMapMarkerAlt size={15} />
                    </span>
                    <span>O melhor da região em um clique</span>
                  </div>
                </div>
              </div>

              <div className={styles.imageBox}>
                <img
                  src="https://images.unsplash.com/photo-1492684223066-81342ee5ff30?q=80&w=1000&auto=format&fit=crop"
                  alt="Público em Evento"
                  className={styles.sectionImg}
                />
              </div>
            </div>
          </div>
        </section>

        {/* CTA FINAL */}
        <section className={styles.ctaSection} aria-labelledby="sec-cta">
          <div className={styles.ctaContent}>
            <h2 id="sec-cta">Pronto para viver a cidade?</h2>
            <p>Explore os eventos de hoje e descubra novas experiências.</p>
            <Link href="/" className={styles.btnPrimary}>
              <span>Explorar Agenda</span>
              <FaArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}