import Icon from '../components/Icon'
import { PageHeading } from '../components/Common'

const versions = [
  { name: 'Version 3', date: 'Publié le 06 déc. à 14:32', author: 'Samira Benali', state: 'Publiée', score: '92%' },
  { name: 'Version 2', date: 'Publié le 02 déc. à 09:10', author: 'Samira Benali', state: 'Archivée', score: '89%' },
  { name: 'Version 1', date: 'Créé le 28 nov. à 16:45', author: 'Nadia Benali', state: 'Archivée', score: '84%' },
]

export default function PublicationsPage({ notify }) {
  return <>
    <PageHeading eyebrow="DIFFUSION" title="Publications" description="Publiez une version consultable par les enseignants, élèves et parents." action={<button className="button button-primary" onClick={() => notify('Nouvelle version publiée')}><Icon name="check" size={16} /> Publier la version actuelle</button>} />
    <div className="publication-summary"><article className="panel"><span className="summary-tile-icon icon-green"><Icon name="shield" /></span><p>Version active</p><strong>Version 3</strong><small>Disponible à tous les acteurs</small></article><article className="panel"><span className="summary-tile-icon icon-blue"><Icon name="users" /></span><p>Consultations</p><strong>386</strong><small>Cette semaine</small></article><article className="panel"><span className="summary-tile-icon icon-purple"><Icon name="activity" /></span><p>Score qualité</p><strong>92%</strong><small>Excellent</small></article></div>
    <section className="panel publication-panel"><div className="panel-heading"><div><p className="eyebrow">HISTORIQUE</p><h2>Versions publiées</h2></div><button className="button button-subtle" onClick={() => notify('Exports préparés')}><Icon name="download" size={16} /> Exports</button></div><div className="version-list">{versions.map((version) => <article className="version-row" key={version.name}><span className="version-mark"><Icon name="calendar" /></span><div><strong>{version.name}</strong><span>{version.date} · {version.author}</span></div><span className="status-badge status-green">{version.score}</span><span className={`status-badge ${version.state === 'Publiée' ? 'status-blue' : 'status-grey'}`}>{version.state}</span><button className="icon-button"><Icon name="dots" /></button></article>)}</div></section>
  </>
}
