import { useMemo, useState } from 'react'
import './App.css'

const navigation = [
  { id: 'dashboard', label: 'Vue d’ensemble', icon: 'grid' },
  { id: 'timetable', label: 'Emploi du temps', icon: 'calendar' },
  { id: 'classes', label: 'Classes', icon: 'users' },
  { id: 'resources', label: 'Matières & enseignants', icon: 'book' },
]

const classes = [
  { name: '6ème A', level: 'Collège', students: 28, teacher: 'Nadia Benali', room: 'Bâtiment A · 1er étage', color: 'blue' },
  { name: '6ème B', level: 'Collège', students: 26, teacher: 'Karim Haddad', room: 'Bâtiment A · 1er étage', color: 'purple' },
  { name: '5ème A', level: 'Collège', students: 30, teacher: 'Sophie Martin', room: 'Bâtiment A · 2ème étage', color: 'green' },
  { name: '4ème A', level: 'Collège', students: 27, teacher: 'Youssef Amrani', room: 'Bâtiment B · 1er étage', color: 'orange' },
  { name: '3ème A', level: 'Collège', students: 29, teacher: 'Claire Dubois', room: 'Bâtiment B · 2ème étage', color: 'pink' },
  { name: '2nde A', level: 'Lycée', students: 32, teacher: 'Thomas Leroy', room: 'Bâtiment C · 1er étage', color: 'teal' },
  { name: '1ère A', level: 'Lycée', students: 25, teacher: 'Amina Rahmani', room: 'Bâtiment C · 2ème étage', color: 'blue' },
  { name: 'Terminale A', level: 'Lycée', students: 24, teacher: 'Marc Petit', room: 'Bâtiment C · 2ème étage', color: 'purple' },
]

const subjects = [
  { name: 'Mathématiques', short: 'MATH', teachers: 5, classes: 8, color: 'blue', icon: 'plus' },
  { name: 'Français', short: 'FR', teachers: 4, classes: 8, color: 'pink', icon: 'quote' },
  { name: 'Sciences', short: 'SCI', teachers: 3, classes: 7, color: 'green', icon: 'flask' },
  { name: 'Histoire-Géo', short: 'HG', teachers: 3, classes: 8, color: 'orange', icon: 'globe' },
  { name: 'Anglais', short: 'EN', teachers: 3, classes: 8, color: 'purple', icon: 'language' },
  { name: 'Arts plastiques', short: 'ART', teachers: 2, classes: 6, color: 'teal', icon: 'palette' },
  { name: 'Éducation physique', short: 'EPS', teachers: 2, classes: 8, color: 'yellow', icon: 'activity' },
  { name: 'Informatique', short: 'INFO', teachers: 2, classes: 5, color: 'blue', icon: 'code' },
]

const teachers = [
  { name: 'Nadia Benali', subject: 'Mathématiques', classes: '6ème A, 5ème A', initials: 'NB', color: 'blue' },
  { name: 'Karim Haddad', subject: 'Sciences', classes: '6ème B, 4ème A', initials: 'KH', color: 'green' },
  { name: 'Sophie Martin', subject: 'Français', classes: '5ème A, 3ème A', initials: 'SM', color: 'pink' },
  { name: 'Youssef Amrani', subject: 'Histoire-Géo', classes: '4ème A, 2nde A', initials: 'YA', color: 'orange' },
  { name: 'Claire Dubois', subject: 'Anglais', classes: '3ème A, 1ère A', initials: 'CD', color: 'purple' },
  { name: 'Thomas Leroy', subject: 'Mathématiques', classes: '2nde A, Terminale A', initials: 'TL', color: 'teal' },
]

const timetable = [
  { day: 0, start: 8, duration: 1.5, subject: 'Mathématiques', teacher: 'N. Benali', room: 'Salle 204', className: '6ème A', color: 'blue' },
  { day: 0, start: 10, duration: 1, subject: 'Français', teacher: 'S. Martin', room: 'Salle 108', className: '5ème A', color: 'pink' },
  { day: 0, start: 13, duration: 1.5, subject: 'Sciences', teacher: 'K. Haddad', room: 'Labo 1', className: '6ème B', color: 'green' },
  { day: 0, start: 15, duration: 1, subject: 'Anglais', teacher: 'C. Dubois', room: 'Salle 302', className: '3ème A', color: 'purple' },
  { day: 1, start: 8.5, duration: 1, subject: 'Histoire-Géo', teacher: 'Y. Amrani', room: 'Salle 112', className: '4ème A', color: 'orange' },
  { day: 1, start: 10, duration: 1.5, subject: 'Mathématiques', teacher: 'T. Leroy', room: 'Salle 205', className: '2nde A', color: 'blue' },
  { day: 1, start: 13, duration: 1, subject: 'Arts plastiques', teacher: 'L. Moreau', room: 'Atelier', className: '5ème A', color: 'teal' },
  { day: 1, start: 14.5, duration: 1.5, subject: 'Français', teacher: 'S. Martin', room: 'Salle 108', className: '3ème A', color: 'pink' },
  { day: 2, start: 8, duration: 1, subject: 'Sciences', teacher: 'K. Haddad', room: 'Labo 1', className: '6ème A', color: 'green' },
  { day: 2, start: 9.5, duration: 1.5, subject: 'Anglais', teacher: 'C. Dubois', room: 'Salle 301', className: '1ère A', color: 'purple' },
  { day: 2, start: 13, duration: 1.5, subject: 'Mathématiques', teacher: 'N. Benali', room: 'Salle 204', className: '6ème A', color: 'blue' },
  { day: 2, start: 15, duration: 1, subject: 'Éducation physique', teacher: 'A. Diallo', room: 'Gymnase', className: '4ème A', color: 'yellow' },
  { day: 3, start: 8.5, duration: 1.5, subject: 'Français', teacher: 'S. Martin', room: 'Salle 108', className: '5ème A', color: 'pink' },
  { day: 3, start: 10.5, duration: 1, subject: 'Informatique', teacher: 'M. Bernard', room: 'Salle info', className: '2nde A', color: 'teal' },
  { day: 3, start: 13, duration: 1, subject: 'Histoire-Géo', teacher: 'Y. Amrani', room: 'Salle 112', className: '4ème A', color: 'orange' },
  { day: 3, start: 14.5, duration: 1.5, subject: 'Mathématiques', teacher: 'T. Leroy', room: 'Salle 205', className: 'Terminale A', color: 'blue' },
  { day: 4, start: 8, duration: 1.5, subject: 'Anglais', teacher: 'C. Dubois', room: 'Salle 302', className: '3ème A', color: 'purple' },
  { day: 4, start: 10, duration: 1, subject: 'Sciences', teacher: 'K. Haddad', room: 'Labo 2', className: '5ème A', color: 'green' },
  { day: 4, start: 13, duration: 1, subject: 'Arts plastiques', teacher: 'L. Moreau', room: 'Atelier', className: '6ème B', color: 'teal' },
  { day: 4, start: 14.5, duration: 1.5, subject: 'Éducation physique', teacher: 'A. Diallo', room: 'Gymnase', className: '2nde A', color: 'yellow' },
]

const weekdays = ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.']
const hours = Array.from({ length: 9 }, (_, index) => `${String(index + 8).padStart(2, '0')}:00`)

function formatTime(time) {
  const hour = Math.floor(time)
  const minutes = time % 1 ? '30' : '00'
  return `${String(hour).padStart(2, '0')}:${minutes}`
}

function Icon({ name, size = 20 }) {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
    left: <path d="m15 18-6-6 6-6" />,
    right: <path d="m9 18 6-6-6-6" />,
    plus: <path d="M12 5v14m-7-7h14" />,
    quote: <><path d="M3 21c3 0 5-2 5-5V5H3v7h4" /><path d="M14 21c3 0 5-2 5-5V5h-5v7h4" /></>,
    flask: <><path d="M9 3h6m-5 0v7l-5.5 9.2A1.2 1.2 0 0 0 5.5 21h13a1.2 1.2 0 0 0 1-1.8L14 10V3" /><path d="M8 16h8" /></>,
    globe: <><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" /></>,
    language: <><path d="m5 8 6 6m-7 0 6-6 2-3M2 5h12M7 2v3m8 17 5-12 5 12m-8-4h6" /></>,
    palette: <><circle cx="13.5" cy="6.5" r=".5" /><circle cx="17.5" cy="10.5" r=".5" /><circle cx="8.5" cy="7.5" r=".5" /><circle cx="6.5" cy="12.5" r=".5" /><path d="M12 22a10 10 0 1 1 10-10c0 1.7-1.3 3-3 3h-1.8c-1 0-1.7 1-1.2 1.9.4.7.6 1.2.6 2.1A3 3 0 0 1 12 22Z" /></>,
    activity: <><path d="M22 12h-4l-3 9L9 3l-3 9H2" /></>,
    code: <><path d="m16 18 6-6-6-6M8 6l-6 6 6 6m6-16-4 20" /></>,
    clock: <><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></>,
    map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z" /><path d="M9 3v15m6-12v15" /></>,
    filter: <><path d="M4 7h16M7 12h10m-7 5h4" /></>,
    arrow: <><path d="M7 17 17 7M7 7h10v10" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    dots: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  }

  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {paths[name] || paths.grid}
    </svg>
  )
}

function Avatar({ initials, color = 'blue', small = false }) {
  return <span className={`avatar avatar-${color}${small ? ' avatar-small' : ''}`}>{initials}</span>
}

function PageHeading({ eyebrow, title, description, action }) {
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {action}
    </div>
  )
}

function StatCard({ icon, label, value, note, change, color }) {
  return (
    <article className="stat-card">
      <div className={`stat-icon icon-${color}`}><Icon name={icon} size={19} /></div>
      <p className="stat-label">{label}</p>
      <div className="stat-value-row"><strong>{value}</strong><span className="stat-change"><Icon name="arrow" size={13} /> {change}</span></div>
      <p className="stat-note">{note}</p>
    </article>
  )
}

function Dashboard({ setPage }) {
  const upcoming = [
    { time: '08:30', subject: 'Histoire-Géo', className: '4ème A', room: 'Salle 112', teacher: 'Youssef Amrani', initials: 'YA', color: 'orange' },
    { time: '10:00', subject: 'Mathématiques', className: '2nde A', room: 'Salle 205', teacher: 'Thomas Leroy', initials: 'TL', color: 'blue' },
    { time: '13:00', subject: 'Arts plastiques', className: '5ème A', room: 'Atelier', teacher: 'Lucie Moreau', initials: 'LM', color: 'teal' },
    { time: '14:30', subject: 'Français', className: '3ème A', room: 'Salle 108', teacher: 'Sophie Martin', initials: 'SM', color: 'pink' },
  ]

  return (
    <>
      <PageHeading
        eyebrow="MARDI 17 NOVEMBRE 2026"
        title="Bonjour, Samira 👋"
        description="Voici ce qui se passe dans votre établissement aujourd’hui."
        action={<button className="button button-primary" onClick={() => setPage('timetable')}><Icon name="calendar" size={17} /> Emploi du temps</button>}
      />

      <div className="stats-grid">
        <StatCard icon="users" label="Élèves" value="1 284" note="Toutes les classes" change="+4,8 %" color="blue" />
        <StatCard icon="book" label="Enseignants" value="48" note="42 en cours aujourd’hui" change="+2" color="purple" />
        <StatCard icon="grid" label="Classes" value="32" note="Collège & lycée" change="Stable" color="orange" />
        <StatCard icon="calendar" label="Matières" value="14" note="Au programme cette semaine" change="+1" color="green" />
      </div>

      <div className="dashboard-grid">
        <section className="panel schedule-preview">
          <div className="panel-heading">
            <div><p className="eyebrow">MARDI · 17 NOVEMBRE</p><h2>Au programme aujourd’hui</h2></div>
            <button className="text-button" onClick={() => setPage('timetable')}>Voir la semaine <Icon name="chevron" size={16} /></button>
          </div>
          <div className="day-summary"><span className="summary-dot" /> 18 cours prévus <span className="summary-separator">·</span> 6 en cours</div>
          <div className="upcoming-list">
            {upcoming.map((item, index) => (
              <article className="upcoming-item" key={item.subject}>
                <div className="upcoming-time">{item.time}<span>{index === 0 ? 'DANS 30 MIN' : index === 1 ? 'DANS 2H' : 'APRÈS-MIDI'}</span></div>
                <span className={`subject-mark mark-${item.color}`} />
                <div className="upcoming-info"><strong>{item.subject}</strong><span>{item.className} <span className="muted-dot">·</span> {item.room}</span></div>
                <div className="upcoming-teacher"><Avatar initials={item.initials} color={item.color} small /><span>{item.teacher}</span></div>
              </article>
            ))}
          </div>
          <button className="button button-subtle full-width" onClick={() => setPage('timetable')}>Consulter tous les cours <Icon name="right" size={16} /></button>
        </section>

        <section className="panel attendance-panel">
          <div className="panel-heading"><div><p className="eyebrow">VUE D’ENSEMBLE</p><h2>Présence des élèves</h2></div><button className="icon-button" aria-label="Plus d’options"><Icon name="dots" /></button></div>
          <div className="attendance-total"><strong>94,8<span>%</span></strong><span className="attendance-change"><Icon name="arrow" size={14} /> 2,1%</span></div>
          <p className="muted-copy">Taux de présence moyen cette semaine</p>
          <div className="attendance-chart" aria-label="Évolution du taux de présence sur la semaine">
            {[52, 70, 60, 84, 72, 92, 75, 96, 68, 80, 65, 88, 72, 100, 78, 91, 67, 82, 72, 94, 75, 86, 62, 90].map((height, index) => <span key={index} style={{ height: `${height}%` }} className={index > 19 ? 'chart-bar chart-bar-highlight' : 'chart-bar'} />)}
          </div>
          <div className="chart-labels"><span>Lun. 16</span><span>Mar. 17</span><span>Mer. 18</span><span>Jeu. 19</span><span>Ven. 20</span></div>
          <div className="attendance-legend"><span><i /> Présents</span><span>Mis à jour il y a 15 min</span></div>
        </section>
      </div>

      <section className="panel classes-panel">
        <div className="panel-heading">
          <div><p className="eyebrow">VIE SCOLAIRE</p><h2>Vos classes</h2></div>
          <button className="text-button" onClick={() => setPage('classes')}>Toutes les classes <Icon name="chevron" size={16} /></button>
        </div>
        <div className="class-overview-grid">
          {classes.slice(0, 4).map((item) => (
            <button className="class-overview-card" key={item.name} onClick={() => setPage('classes')}>
              <span className={`class-emblem emblem-${item.color}`}>{item.name.split(' ')[0]}</span>
              <span className="class-overview-info"><strong>{item.name}</strong><span>{item.students} élèves</span></span>
              <Icon name="chevron" size={16} />
            </button>
          ))}
        </div>
      </section>
      <p className="demo-caption"><span /> Données de démonstration · non connectées à une base de données</p>
    </>
  )
}

function getWeekDates(offset) {
  const monday = new Date(2026, 10, 16 + offset * 7)
  return Array.from({ length: 5 }, (_, index) => {
    const date = new Date(monday)
    date.setDate(monday.getDate() + index)
    return date
  })
}

function formatWeek(dates) {
  const start = dates[0]
  const end = dates[4]
  const month = new Intl.DateTimeFormat('fr-FR', { month: 'long' })
  if (start.getMonth() === end.getMonth()) return `${start.getDate()} – ${end.getDate()} ${month.format(end)} ${end.getFullYear()}`
  return `${start.getDate()} ${month.format(start)} – ${end.getDate()} ${month.format(end)} ${end.getFullYear()}`
}

function TimetablePage({ weekOffset, setWeekOffset }) {
  const dates = getWeekDates(weekOffset)
  return (
    <>
      <PageHeading eyebrow="ORGANISATION" title="Emploi du temps" description="Retrouvez les cours et les salles de la semaine." action={<button className="button button-primary"><Icon name="plus" size={17} /> Ajouter un cours</button>} />
      <section className="panel timetable-panel">
        <div className="timetable-toolbar">
          <div className="week-controls">
            <button className="icon-button week-arrow" onClick={() => setWeekOffset(weekOffset - 1)} aria-label="Semaine précédente"><Icon name="left" /></button>
            <button className="icon-button week-arrow" onClick={() => setWeekOffset(weekOffset + 1)} aria-label="Semaine suivante"><Icon name="right" /></button>
            <strong>{formatWeek(dates)}</strong>
            {weekOffset !== 0 && <button className="today-button" onClick={() => setWeekOffset(0)}>Cette semaine</button>}
          </div>
          <button className="button button-subtle"><Icon name="filter" size={17} /> Tous les niveaux <Icon name="chevron" size={15} /></button>
        </div>
        <div className="calendar-scroll">
          <div className="calendar-grid">
            <div className="calendar-corner">HEURE</div>
            {weekdays.map((day, index) => <div className="calendar-day-heading" key={day}><span>{day}</span><strong className={weekOffset === 0 && index === 1 ? 'date-current' : ''}>{dates[index].getDate()}</strong></div>)}
            {hours.map((hour, index) => <div className="hour-label" key={hour} style={{ gridRow: index + 2 }}>{hour}</div>)}
            {weekdays.map((day, index) => (
              <div className="calendar-day-column" key={day} style={{ gridColumn: index + 2, gridRow: '2 / 11' }}>
                {timetable.filter((event) => event.day === index).map((event) => {
                  const end = event.start + event.duration
                  return (
                    <article
                      className={`calendar-event event-${event.color}`}
                      key={`${event.day}-${event.start}-${event.subject}`}
                      style={{ top: `${(event.start - 8) * 84}px`, height: `${event.duration * 84 - 7}px` }}
                    >
                      <strong>{event.subject}</strong>
                      <span>{formatTime(event.start)} – {formatTime(end)}</span>
                      <small>{event.className} · {event.room}</small>
                      <small>{event.teacher}</small>
                    </article>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
        <div className="calendar-legend"><span><i className="legend-blue" /> Sciences & maths</span><span><i className="legend-pink" /> Langues & lettres</span><span><i className="legend-green" /> Activités</span><span className="demo-inline">Planning simulé pour la démonstration</span></div>
      </section>
      <p className="demo-caption"><span /> Données de démonstration · les changements ne sont pas enregistrés</p>
    </>
  )
}

function ClassesPage() {
  const [query, setQuery] = useState('')
  const [level, setLevel] = useState('Toutes')
  const filteredClasses = useMemo(() => classes.filter((item) =>
    item.name.toLowerCase().includes(query.toLowerCase())
    && (level === 'Toutes' || item.level === level),
  ), [query, level])

  return (
    <>
      <PageHeading eyebrow="VIE SCOLAIRE" title="Classes" description="Les groupes et leurs informations principales." action={<button className="button button-primary"><Icon name="plus" size={17} /> Nouvelle classe</button>} />
      <section className="panel directory-panel">
        <div className="directory-toolbar">
          <label className="search-field"><Icon name="search" size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher une classe…" aria-label="Rechercher une classe" /></label>
          <label className="select-field"><Icon name="filter" size={17} /><select value={level} onChange={(event) => setLevel(event.target.value)} aria-label="Filtrer par niveau"><option>Toutes</option><option>Collège</option><option>Lycée</option></select></label>
          <span className="results-count">{filteredClasses.length} classes</span>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>CLASSE</th><th>NIVEAU</th><th>EFFECTIF</th><th>ENSEIGNANT PRINCIPAL</th><th>SALLE PRINCIPALE</th><th /></tr></thead>
            <tbody>{filteredClasses.map((item) => {
              const teacher = teachers.find((person) => person.name === item.teacher)
              return <tr key={item.name}>
                <td><div className="table-class"><span className={`class-emblem emblem-${item.color}`}>{item.name.split(' ')[0]}</span><strong>{item.name}</strong></div></td>
                <td><span className={`level-badge ${item.level === 'Lycée' ? 'level-high' : ''}`}>{item.level}</span></td>
                <td><strong className="student-count">{item.students}</strong><span className="table-muted"> élèves</span></td>
                <td><div className="person-cell"><Avatar initials={teacher?.initials || '—'} color={teacher?.color || item.color} small /><span>{item.teacher}</span></div></td>
                <td className="table-muted">{item.room}</td>
                <td><button className="icon-button row-action" aria-label={`Options pour ${item.name}`}><Icon name="dots" /></button></td>
              </tr>
            })}</tbody>
          </table>
          {filteredClasses.length === 0 && <div className="empty-state"><Icon name="search" size={24} /><strong>Aucune classe trouvée</strong><span>Essayez un autre nom ou niveau.</span></div>}
        </div>
        <div className="table-footer">Affichage de <strong>{filteredClasses.length}</strong> classe{filteredClasses.length > 1 ? 's' : ''} sur {classes.length}</div>
      </section>
      <p className="demo-caption"><span /> Données de démonstration · modifications non disponibles</p>
    </>
  )
}

function ResourcesPage() {
  const [tab, setTab] = useState('subjects')
  const [query, setQuery] = useState('')
  const filteredSubjects = subjects.filter((item) => item.name.toLowerCase().includes(query.toLowerCase()))
  const filteredTeachers = teachers.filter((item) => `${item.name} ${item.subject}`.toLowerCase().includes(query.toLowerCase()))

  return (
    <>
      <PageHeading eyebrow="ÉQUIPE PÉDAGOGIQUE" title="Matières & enseignants" description="Les disciplines enseignées et les membres de l’équipe." action={<button className="button button-primary"><Icon name="plus" size={17} /> Ajouter une ressource</button>} />
      <div className="resource-summary">
        <div className="summary-tile"><span className="summary-tile-icon icon-blue"><Icon name="book" size={18} /></span><span><strong>14</strong><small>matières enseignées</small></span></div>
        <div className="summary-tile"><span className="summary-tile-icon icon-purple"><Icon name="users" size={18} /></span><span><strong>48</strong><small>enseignants actifs</small></span></div>
        <div className="summary-tile"><span className="summary-tile-icon icon-green"><Icon name="check" size={18} /></span><span><strong>98%</strong><small>des cours planifiés</small></span></div>
      </div>
      <section className="panel resources-panel">
        <div className="resource-toolbar">
          <div className="tabs" role="tablist" aria-label="Ressources">
            <button className={tab === 'subjects' ? 'tab active-tab' : 'tab'} onClick={() => setTab('subjects')} role="tab" aria-selected={tab === 'subjects'}>Matières <span>14</span></button>
            <button className={tab === 'teachers' ? 'tab active-tab' : 'tab'} onClick={() => setTab('teachers')} role="tab" aria-selected={tab === 'teachers'}>Enseignants <span>48</span></button>
          </div>
          <label className="search-field resource-search"><Icon name="search" size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={tab === 'subjects' ? 'Rechercher une matière…' : 'Rechercher un enseignant…'} aria-label="Rechercher dans les ressources" /></label>
        </div>
        {tab === 'subjects' ? (
          filteredSubjects.length ? <div className="subjects-grid">{filteredSubjects.map((subject) => <article className="subject-card" key={subject.name}>
            <span className={`subject-card-icon icon-${subject.color}`}><Icon name={subject.icon} size={21} /></span>
            <div className="subject-card-content"><span className={`subject-code code-${subject.color}`}>{subject.short}</span><h3>{subject.name}</h3><p>{subject.teachers} enseignants <span>·</span> {subject.classes} classes</p></div>
            <button className="icon-button" aria-label={`Options ${subject.name}`}><Icon name="dots" /></button>
          </article>)}</div> : <div className="empty-state"><strong>Aucune matière trouvée</strong><span>Essayez une autre recherche.</span></div>
        ) : (
          filteredTeachers.length ? <div className="teacher-list">{filteredTeachers.map((teacher) => <article className="teacher-row" key={teacher.name}>
            <Avatar initials={teacher.initials} color={teacher.color} />
            <div className="teacher-name"><strong>{teacher.name}</strong><span>{teacher.subject}</span></div>
            <div className="teacher-classes"><span>CLASSES</span><strong>{teacher.classes}</strong></div>
            <span className="teacher-status"><i /> En activité</span>
            <button className="icon-button" aria-label={`Options ${teacher.name}`}><Icon name="dots" /></button>
          </article>)}</div> : <div className="empty-state"><strong>Aucun enseignant trouvé</strong><span>Essayez un autre nom ou une matière.</span></div>
        )}
      </section>
      <p className="demo-caption"><span /> Données de démonstration · annuaire fictif, non synchronisé</p>
    </>
  )
}

function App() {
  const [page, setPage] = useState('dashboard')
  const [weekOffset, setWeekOffset] = useState(0)
  const activePage = navigation.find((item) => item.id === page)

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setPage('dashboard') }}>
          <span className="brand-mark"><span /><span /><span /><span /></span>
          <span className="brand-name">smart<span>timetable</span><small>ESPACE ÉTABLISSEMENT</small></span>
        </a>
        <div className="school-switcher"><span className="school-avatar">L</span><span><strong>Les Lumières</strong><small>Établissement scolaire</small></span><Icon name="chevron" size={16} /></div>
        <p className="nav-label">MENU PRINCIPAL</p>
        <nav className="main-nav" aria-label="Navigation principale">
          {navigation.map((item) => <button key={item.id} className={`nav-item ${page === item.id ? 'nav-active' : ''}`} onClick={() => setPage(item.id)}><Icon name={item.icon} size={19} /><span>{item.label}</span>{item.id === 'timetable' && <span className="nav-dot" />}</button>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><span className="help-icon">?</span><strong>Besoin d’aide ?</strong><p>Notre équipe est là pour vous accompagner.</p><button>Centre d’assistance <Icon name="chevron" size={14} /></button></div>
          <div className="sidebar-profile"><Avatar initials="SB" color="blue" /><span><strong>Samira Benali</strong><small>Administratrice</small></span><button className="icon-button" aria-label="Options du profil"><Icon name="dots" /></button></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><span>Les Lumières</span><Icon name="chevron" size={14} /><strong>{activePage?.label}</strong></div>
          <div className="topbar-actions"><span className="demo-pill"><i /> MODE DÉMO</span><button className="icon-button notification-button" aria-label="Notifications"><Icon name="bell" size={19} /><i /></button><span className="topbar-divider" /><div className="topbar-user"><Avatar initials="SB" color="blue" small /><span>Samira Benali</span><Icon name="chevron" size={15} /></div></div>
        </header>
        <div className="page-content">
          {page === 'dashboard' && <Dashboard setPage={setPage} />}
          {page === 'timetable' && <TimetablePage weekOffset={weekOffset} setWeekOffset={setWeekOffset} />}
          {page === 'classes' && <ClassesPage />}
          {page === 'resources' && <ResourcesPage />}
          <footer className="app-footer"><span>© 2026 SmartTimetable</span><span>Interface de présentation · données fictives</span><span>Version démo 1.0</span></footer>
        </div>
      </main>
    </div>
  )
}

export default App
