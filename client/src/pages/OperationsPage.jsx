import { useState } from 'react'
import Icon from '../components/Icon'
import { PageHeading } from '../components/Common'
import { absences, replacements } from '../data/mockData'

export default function OperationsPage({ type, openModal, notify }) {
  const [tab, setTab] = useState(type)
  const absenceView = tab === 'absences'
  return <>
    <PageHeading eyebrow={absenceView ? 'ÉQUIPE' : 'CONTINUITÉ PÉDAGOGIQUE'} title={absenceView ? 'Indisponibilités' : 'Remplacements'} description={absenceView ? 'Déclarez les absences et consultez les disponibilités.' : 'Proposez des remplaçants disponibles pour chaque absence.'} action={<button className="button button-primary" onClick={() => openModal(tab)}><Icon name="plus" size={17} /> {absenceView ? 'Déclarer une absence' : 'Nouveau remplacement'}</button>} />
    <section className="panel operations-panel">
      <div className="operations-toolbar"><div className="tabs"><button className={`tab ${tab === 'absences' ? 'active-tab' : ''}`} onClick={() => setTab('absences')}>Indisponibilités</button><button className={`tab ${tab === 'replacements' ? 'active-tab' : ''}`} onClick={() => setTab('replacements')}>Remplacements</button></div><button className="button button-subtle"><Icon name="filter" size={16} /> Toutes les périodes</button></div>
      {tab === 'absences' ? <div className="table-scroll"><table className="data-table"><thead><tr><th>ENSEIGNANT</th><th>DATE</th><th>PÉRIODE</th><th>MOTIF</th><th>STATUT</th><th /></tr></thead><tbody>{absences.map((item) => <tr key={item.id}><td><strong>{item.teacher}</strong></td><td>{item.date}</td><td>{item.period}</td><td>{item.reason}</td><td><span className={`status-badge ${item.status === 'Validée' ? 'status-green' : 'status-orange'}`}>{item.status}</span></td><td><button className="icon-button"><Icon name="dots" /></button></td></tr>)}</tbody></table></div> :
      <div className="replacement-list">{replacements.map((item) => <article className="replacement-card" key={item.id}><div className="replacement-date"><strong>{item.date.split(' ')[0]}</strong><span>{item.date.split(' ').slice(1).join(' ')}</span></div><div className="replacement-main"><span>{item.className} · {item.subject}</span><h3>{item.absent} → {item.replacement}</h3><p>Remplaçant disponible sur ce créneau</p></div><span className="status-badge status-orange">{item.status}</span><button className="button button-subtle" onClick={() => notify('Remplacement validé')}>Valider</button></article>)}</div>}
    </section>
  </>
}
