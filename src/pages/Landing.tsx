import { buttonClass, Logo, ThemeToggle } from '../components/ui'
import { LandingLine } from '../components/charts/LandingLine'

export function Landing() {
  return (
    <div className="landing">
      <header className="landing-head">
        <Logo />
        <div className="landing-actions">
          <ThemeToggle />
          <a className={buttonClass('quiet', 'button--small')} href="#/login">
            Entrar
          </a>
          <a className={buttonClass('primary', 'button--small')} href="#/register">
            Criar conta
          </a>
        </div>
      </header>

      <section className="hero">
        <h1 className="hero-title">Entenda a evolução da sua carteira.</h1>
        <div className="hero-copy">
          <p className="hero-text">
            Portfy reúne suas compras, vendas e posições para mostrar o que mudou, quando mudou e onde seu dinheiro está.
          </p>
          <div className="hero-actions">
            <a className={buttonClass()} href="#/dashboard">
              Abrir carteira
            </a>
            <a className={buttonClass('quiet')} href="#/register">
              Criar conta
            </a>
          </div>
        </div>

        <figure className="hero-figure">
          <LandingLine />
          <div className="hero-times">
            <span>primeiras compras</span>
            <span>últimas compras</span>
          </div>
          <figcaption className="hero-caption">
            Linha ilustrativa. A evolução real vem das movimentações da sua carteira.
          </figcaption>
        </figure>
      </section>

      <section className="explain">
        <dl>
          <div className="explain-row">
            <dt className="explain-term">Aplicações acumuladas</dt>
            <dd className="explain-desc">A soma das compras registradas, organizada no tempo.</dd>
          </div>
          <div className="explain-row">
            <dt className="explain-term">Posições por classe</dt>
            <dd className="explain-desc">Ações, FIIs, ETFs e cripto separados, com quantidade e preço médio.</dd>
          </div>
          <div className="explain-row">
            <dt className="explain-term">Histórico de operações</dt>
            <dd className="explain-desc">Cada compra e venda com data, preço e valor total.</dd>
          </div>
        </dl>
      </section>
    </div>
  )
}
