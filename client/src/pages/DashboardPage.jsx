import Icon from '../components/Icon'
import { Avatar, PageHeading, StatCard } from '../components/Common'

export default function DashboardPage({ setPage }) {
  const upcoming = [
    { time: '08:30', subject: 'Histoire-Géo', className: '4ème A', room: 'Salle 112', teacher: 'Youssef Amrani', initials: 'YA', color: 'orange' },
    { time: '10:00', subject: 'Mathématiques', className: '2nde A', room: 'Salle 205', teacher: 'Thomas Leroy', initials: 'TL', color: 'blue' },
    { time: '13:00', subject: 'Arts plastiques', className: '5ème A', room: 'Atelier', teacher: 'Lucie Moreau', initials: 'LM', color: 'teal' },
  ]
  return <>
    <PageHeading eyebrow="DIMANCHE 06 DECEMBRE 2026" title="Bonjour 👋" description="Voici ce qui se passe dans votre établissement aujourd’hui." action={<button className="button button-primary" onClick={() => setPage('timetable')}><Icon name="calendar" size={17} /> Emploi du temps</button>} />
    <div className="stats-grid">
      <StatCard icon="users" label="Élèves" value="1 284" note="Toutes les classes" change="+4,8 %" color="blue" />
      <StatCard icon="book" label="Enseignants" value="48" note="42 disponibles" change="+2" color="purple" />
      <StatCard icon="grid" label="Classes" value="32" note="Collège & lycée" change="Stable" color="orange" />
      <StatCard icon="calendar" label="Salles" value="18" note="14 disponibles" change="+1" color="green" />
    </div>
    <div className="dashboard-grid">
      <section className="panel schedule-preview">
        <div className="panel-heading"><div><p className="eyebrow">AUJOURD’HUI</p><h2>Prochains cours</h2></div><button className="text-button" onClick={() => setPage('timetable')}>Voir la semaine <Icon name="chevron" size={16} /></button></div>
        <div className="upcoming-list">{upcoming.map((item) => <article className="upcoming-item" key={item.subject}><div className="upcoming-time">{item.time}</div><span className={`subject-mark mark-${item.color}`} /><div className="upcoming-info"><strong>{item.subject}</strong><span>{item.className} · {item.room}</span></div><div className="upcoming-teacher"><Avatar initials={item.initials} color={item.color} small /><span>{item.teacher}</span></div></article>)}</div>
      </section>
      <section className="panel attendance-panel">
        <div className="panel-heading"><div><p className="eyebrow">QUALITÉ</p><h2>Emploi du temps</h2></div><Icon name="shield" /></div>
        <div className="attendance-total"><strong>92<span>%</span></strong><span className="attendance-change"><Icon name="arrow" size={14} /> 6%</span></div>
        <p className="muted-copy">Score de qualité global</p>
        <div className="quality-bars">{[92, 88, 95, 85, 92].map((value, index) => <div key={index}><span>Sem. {index + 1}</span><i><b style={{ width: `${value}%` }} /></i><strong>{value}%</strong></div>)}</div>
      </section>
    </div>
  </>
}
