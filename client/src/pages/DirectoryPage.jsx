import { useMemo, useState } from 'react'
import Icon from '../components/Icon'
import { Avatar, PageHeading } from '../components/Common'
import { classes, subjects, teachers, rooms } from '../data/mockData'

export default function DirectoryPage({ type, openModal }) {
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState(type === 'resources' ? 'subjects' : 'classes')
  const title = type === 'resources' ? 'Matières & enseignants' : type === 'rooms' ? 'Salles & équipements' : 'Classes'
  const eyebrow = type === 'resources' ? 'ÉQUIPE PÉDAGOGIQUE' : type === 'rooms' ? 'INFRASTRUCTURE' : 'VIE SCOLAIRE'
  const actionLabel = type === 'resources' ? 'Ajouter une ressource' : type === 'rooms' ? 'Nouvelle salle' : 'Nouvelle classe'
  const filteredClasses = useMemo(() => classes.filter((item) => `${item.name} ${item.teacher}`.toLowerCase().includes(query.toLowerCase())), [query])
  const filteredSubjects = subjects.filter((item) => item.name.toLowerCase().includes(query.toLowerCase()))
  const filteredTeachers = teachers.filter((item) => `${item.name} ${item.subject}`.toLowerCase().includes(query.toLowerCase()))
  const filteredRooms = rooms.filter((item) => `${item.name} ${item.type}`.toLowerCase().includes(query.toLowerCase()))

  return <>
    <PageHeading eyebrow={eyebrow} title={title} description="Consultez les référentiels et gérez les données de l’établissement." action={<button className="button button-primary" onClick={() => openModal(type)}><Icon name="plus" size={17} /> {actionLabel}</button>} />
    {type === 'resources' && <div className="resource-summary"><div className="summary-tile"><span className="summary-tile-icon icon-blue"><Icon name="book" /></span><span><strong>{subjects.length}</strong><small>matières</small></span></div><div className="summary-tile"><span className="summary-tile-icon icon-purple"><Icon name="users" /></span><span><strong>{teachers.length}</strong><small>enseignants</small></span></div><div className="summary-tile"><span className="summary-tile-icon icon-green"><Icon name="check" /></span><span><strong>98%</strong><small>cours planifiés</small></span></div></div>}
    <section className="panel directory-panel">
      {type === 'resources' && <div className="resource-toolbar"><div className="tabs" role="tablist"><button className={`tab ${tab === 'subjects' ? 'active-tab' : ''}`} onClick={() => setTab('subjects')}>Matières</button><button className={`tab ${tab === 'teachers' ? 'active-tab' : ''}`} onClick={() => setTab('teachers')}>Enseignants</button></div><label className="search-field"><Icon name="search" size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher…" /></label></div>}
      {type !== 'resources' && <div className="directory-toolbar"><label className="search-field"><Icon name="search" size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={type === 'rooms' ? 'Rechercher une salle…' : 'Rechercher une classe…'} /></label><span className="results-count">{type === 'rooms' ? filteredRooms.length : filteredClasses.length} résultats</span></div>}
      {type === 'classes' && <div className="table-scroll"><table className="data-table"><thead><tr><th>CLASSE</th><th>NIVEAU</th><th>EFFECTIF</th><th>ENSEIGNANT PRINCIPAL</th><th>SALLE</th><th /></tr></thead><tbody>{filteredClasses.map((item) => <tr key={item.id}><td><div className="table-class"><span className={`class-emblem emblem-${item.color}`}>{item.name.slice(0, 2)}</span><strong>{item.name}</strong></div></td><td><span className="level-badge">{item.level}</span></td><td><strong>{item.students}</strong> élèves</td><td>{item.teacher}</td><td className="table-muted">{item.room}</td><td><button className="icon-button"><Icon name="dots" /></button></td></tr>)}</tbody></table></div>}
      {type === 'rooms' && <div className="room-grid">{filteredRooms.map((room) => <article className="room-card" key={room.id}><div className={`room-icon icon-${room.status === 'Disponible' ? 'green' : 'orange'}`}><Icon name="map" /></div><div><span className="room-type">{room.type}</span><h3>{room.name}</h3><p>{room.capacity} places · {room.floor}</p><small>{room.equipment}</small></div><span className={`status-badge ${room.status === 'Disponible' ? 'status-green' : 'status-orange'}`}>{room.status}</span></article>)}</div>}
      {type === 'resources' && tab === 'subjects' && <div className="subjects-grid">{filteredSubjects.map((subject) => <article className="subject-card" key={subject.id}><span className={`subject-card-icon icon-${subject.color}`}><Icon name={subject.icon} /></span><div className="subject-card-content"><span className={`subject-code code-${subject.color}`}>{subject.short}</span><h3>{subject.name}</h3><p>{subject.weeklyHours} h/semaine · {subject.teacherCount} enseignants</p></div><button className="icon-button"><Icon name="dots" /></button></article>)}</div>}
      {type === 'resources' && tab === 'teachers' && <div className="teacher-list">{filteredTeachers.map((teacher) => <article className="teacher-row" key={teacher.id}><Avatar initials={teacher.initials} color={teacher.color} /><div className="teacher-name"><strong>{teacher.name}</strong><span>{teacher.subject}</span></div><div className="teacher-classes"><span>CHARGE</span><strong>{teacher.load} h / semaine</strong></div><span className="teacher-status"><i /> {teacher.availability}</span><button className="icon-button"><Icon name="dots" /></button></article>)}</div>}
    </section>
  </>
}
