import Icon from '../components/Icon'
import { PageHeading } from '../components/Common'

const constraints = [
  { name: 'Un enseignant à la fois', category: 'Obligatoire', detail: 'Aucun chevauchement pour un enseignant', weight: 'Bloquant' },
  { name: 'Une salle disponible', category: 'Obligatoire', detail: 'Capacité et équipement compatibles', weight: 'Bloquant' },
  { name: 'Volume horaire matière', category: 'Obligatoire', detail: 'Respect des heures hebdomadaires', weight: 'Bloquant' },
  { name: 'Pas plus de deux heures consécutives', category: 'Préférence', detail: 'Une même matière', weight: 'Score 25%' },
  { name: 'Matières exigeantes le matin', category: 'Préférence', detail: 'Mathématiques, sciences, informatique', weight: 'Score 20%' },
  { name: 'Répartition équilibrée', category: 'Préférence', detail: 'Sur les cinq jours ouvrés', weight: 'Score 15%' },
]

export default function ConstraintsPage({ openModal }) {
  return <>
    <PageHeading eyebrow="PARAMÈTRES" title="Contraintes & journée type" description="Configurez les règles obligatoires, les préférences et les horaires du matin et de l’après-midi." action={<button className="button button-primary" onClick={() => openModal('constraint')}><Icon name="plus" size={17} /> Nouvelle règle</button>} />
    <section className="panel constraints-panel">
      <div className="day-type-grid">
        <article><span className="summary-tile-icon icon-blue"><Icon name="clock" /></span><p>Début des cours</p><strong>08:00</strong></article>
        <article><span className="summary-tile-icon icon-orange"><Icon name="clock" /></span><p>Pause déjeuner</p><strong>12:00 – 13:00</strong></article>
        <article><span className="summary-tile-icon icon-green"><Icon name="clock" /></span><p>Fin des cours</p><strong>17:00</strong></article>
      </div>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>RÈGLE</th><th>TYPE</th><th>DESCRIPTION</th><th>POIDS</th><th /></tr></thead><tbody>{constraints.map((item) => <tr key={item.name}><td><strong>{item.name}</strong></td><td><span className={`status-badge ${item.category === 'Obligatoire' ? 'status-orange' : 'status-blue'}`}>{item.category}</span></td><td>{item.detail}</td><td>{item.weight}</td><td><button className="icon-button"><Icon name="dots" /></button></td></tr>)}</tbody></table></div>
    </section>
  </>
}
