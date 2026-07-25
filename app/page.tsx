import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import { SiteHeader } from "@/components/SiteHeader";
import { PublicGallery } from "@/components/PublicGallery";
import { barbers, services } from "@/lib/demo-data";
import { formatCurrency } from "@/lib/format";
import { OWNER_WHATSAPP_DISPLAY, whatsappUrl } from "@/lib/contact";

const Arrow = () => <span aria-hidden="true">↗</span>;

export default function Home() {
  return (
    <main id="inicio">
      <SiteHeader />

      <section className="hero">
        <div className="hero__glow" />
        <div className="shell hero__grid">
          <div className="hero__copy">
            <p className="eyebrow"><span /> Tradição, cuidado e estilo</p>
            <h1>Seu estilo.<br /><em>Seu horário.</em></h1>
            <p className="hero__description">
              Escolha o profissional, reserve em poucos passos e acompanhe seu
              atendimento sem complicação.
            </p>
            <div className="hero__actions">
              <Link className="button button--gold" href="/agendar">
                Agendar horário <Arrow />
              </Link>
              <a className="button button--ghost" href="#equipe">Conhecer a equipe</a>
            </div>

            <div className="live-card" aria-label="Próximo atendimento confirmado">
              <div className="live-card__heading">
                <span className="live-status"><i /> Agenda ao vivo</span>
                <small>Atualizado agora</small>
              </div>
              <div className="live-card__details">
                <strong>10:30</strong>
                <span>Corte + barba</span>
                <span>Rafael</span>
                <b>Confirmado</b>
              </div>
            </div>

            <div className="proof">
              <strong>4,9</strong>
              <span className="proof__stars">★★★★★</span>
              <small>Mais de 1.200 atendimentos</small>
            </div>
          </div>

          <div className="hero__team" aria-label="Nossa equipe">
            {barbers.map((barber, index) => (
              <article className={`barber-portrait barber-portrait--${index + 1}`} key={barber.id}>
                <img src={barber.image} alt={`Barbeiro ${barber.name}`} />
                <div className="barber-portrait__overlay">
                  <strong>{barber.name}</strong>
                  <span>{barber.specialty}</span>
                  <small><i /> Disponível hoje</small>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--cream" id="servicos">
        <div className="shell">
          <div className="section-heading">
            <div>
              <p className="eyebrow eyebrow--dark"><span /> Serviços</p>
              <h2>O cuidado que<br />completa seu estilo.</h2>
            </div>
            <p>Serviços objetivos, valores transparentes e horários que respeitam a sua rotina.</p>
          </div>
          <div className="service-grid">
            {services.map((service, index) => (
              <article className="service-card" key={service.id}>
                <span className="service-card__number">0{index + 1}</span>
                <div>
                  <h3>{service.name}</h3>
                  <p>{service.description}</p>
                </div>
                <div className="service-card__meta">
                  <span>{service.duration} min</span>
                  <strong>{formatCurrency(service.price)}</strong>
                </div>
              </article>
            ))}
          </div>
          <Link className="button button--dark section-cta" href="/agendar">Escolher serviço <Arrow /></Link>
        </div>
      </section>

      <section className="section team-section" id="equipe">
        <div className="shell">
          <div className="section-heading section-heading--light">
            <div>
              <p className="eyebrow"><span /> Profissionais</p>
              <h2>Escolha quem vai<br />cuidar do seu visual.</h2>
            </div>
            <p>Cada profissional possui agenda própria, especialidades e horários atualizados.</p>
          </div>
          <div className="team-grid">
            {barbers.map((barber) => (
              <article className="team-card" key={barber.id}>
                <div className="team-card__image"><img src={barber.image} alt={barber.name} /></div>
                <div className="team-card__body">
                  <div><h3>{barber.name}</h3><span>★ {barber.rating}</span></div>
                  <p>{barber.specialty}</p>
                  <Link href={`/agendar?barbeiro=${barber.id}`}>Ver horários <Arrow /></Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section gallery-section" id="galeria">
        <div className="shell">
          <div className="section-heading section-heading--light">
            <div>
              <p className="eyebrow"><span /> Trabalhos recentes</p>
              <h2>Inspiração para<br />o seu próximo corte.</h2>
            </div>
            <p>A galeria é atualizada pelos próprios barbeiros com os trabalhos mais recentes da equipe.</p>
          </div>
          <PublicGallery />
        </div>
      </section>

      <section className="quick-cta">
        <div className="shell quick-cta__inner">
          <div>
            <p className="eyebrow eyebrow--dark"><span /> Sem fila, sem ligação</p>
            <h2>Seu próximo corte<br />está a poucos cliques.</h2>
          </div>
          <Link className="button button--dark" href="/agendar">Agendar agora <Arrow /></Link>
          <a className="button button--outline-dark" href={whatsappUrl("Olá! Quero saber mais sobre os horários da barbearia.")} target="_blank" rel="noreferrer">Falar no WhatsApp</a>
        </div>
      </section>

      <footer className="site-footer">
        <div className="shell site-footer__top">
          <BrandMark />
          <p>Rua Principal, 120 · Centro<br />Seg–Sáb, 09h às 19h<br />{OWNER_WHATSAPP_DISPLAY}</p>
          <div><a href="#">Instagram</a><a href={whatsappUrl("Olá! Vim pelo site do Elgélio Barber Shop.")} target="_blank" rel="noreferrer">WhatsApp</a></div>
        </div>
        <div className="shell site-footer__bottom">
          <span>© {new Date().getFullYear()} Elgélio Barber Shop</span>
          <span>Agendamento inteligente</span>
        </div>
      </footer>
    </main>
  );
}
