import Icon from '../components/Icon'
import { PageHeading } from '../components/Common'
import { teachers, rooms } from '../data/mockData'

export default function StatisticsPage() {
  return <>
    <PageHeading eyebrow="ANALYSES" title="Statistiques" description="Analysez les charges, l’occupation des salles et les créneaux disponibles." action={<button className="button button-subtle"><Icon name="download" size={16} /> Exporter le rapport</button>} />
    <div className="stats-grid"><article className="stat-card"><div className="stat-icon icon-purple"><Icon name="users" /></div><p className="stat-label">Charge moyenne</p><div className="stat-value-row"><strong>17 h</strong></div><p className="stat-note">par enseignant</p></article><article className="stat-card"><div className="stat-icon icon-green"><Icon name="map" /></div><p className="stat-label">Occupation salles</p><div className="stat-value-row"><strong>78%</strong></div><p className="stat-note">sur les heures ouvrées</p></article><article className="stat-card"><div className="stat-icon icon-orange"><Icon name="clock" /></div><p className="stat-label">Heures creuses</p><div className="stat-value-row"><strong>12 h</strong></div><p className="stat-note">à replanifier</p></article><article className="stat-card"><div className="stat-icon icon-blue"><Icon name="activity" /></div><p className="stat-label">Conflits</p><div className="stat-value-row"><strong>2</strong></div><p className="stat-note">à résoudre</p></article></div>
    <div className="statistics-grid"><section className="panel"><div className="panel-heading"><div><p className="eyebrow">CHARGE</p><h2>Charge des enseignants</h2></div></div><div className="bar-list">{teachers.map((teacher) => <div className="bar-row" key={teacher.id}><AvatarText name={teacher.name} /><span><i><b style={{ width: `${teacher.load / 20 * 100}%` }} /></i></span><strong>{teacher.load} h</strong></div>)}</div></section><section className="panel"><div className="panel-heading"><div><p className="eyebrow">RESSOURCES</p><h2>Occupation des salles</h2></div></div><div className="bar-list">{rooms.map((room) => <div className="bar-row" key={room.id}><AvatarText name={room.name} /><span><i><b style={{ width: `${room.status === 'Disponible' ? '78%' : '42%'}` }} /></i></span><strong>{room.status === 'Disponible' ? '78%' : '42%'}</strong></div>)}</div></section></div>
  </>
}

function AvatarText({ name }) { return <div className="bar-name">{name}</div> }
