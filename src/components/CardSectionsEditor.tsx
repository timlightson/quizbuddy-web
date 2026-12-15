import { hasSectionContent, sectionValue } from '../lib/cardSections'
import { useStore } from '../lib/store'
import type { Card, CardSection, StudySet } from '../lib/types'
import { plural, uid } from '../lib/utils'
import { AutoText, useConfirm } from './ui'
import { IImage, IPen, IPlus, ITrash, IUp } from './Icons'
import CardSideEditor from './CardSideEditor'

export function CardSectionsEditor({set}: {set: StudySet}) {
  const {confirm, dialog} = useConfirm()
  const sections = set.sections ?? []
  const change = (edit: (sections: CardSection[]) => CardSection[]) => {
    const state = useStore.getState()
    const current = state.sets.find(studySet => studySet.id === set.id)
    if (current) state.updateSet(set.id, { sections:edit(current.sections ?? []) })
  }

  function add(type: CardSection['type']) {
    const name = type === 'image' ? 'Image section' : 'Text section'
    change(current => {
      const names = new Set(current.map(section => section.name))
      let candidate = name
      for (let number = 2; names.has(candidate); number++) candidate = `${name} ${number}`
      return [...current, {id:uid(), name:candidate, type}]
    })
  }

  function move(id: string, offset: number) {
    change(current => {
      const index = current.findIndex(section => section.id === id)
      const target = index + offset
      if (index < 0 || target < 0 || target >= current.length) return current
      const next = current.slice()
      const [section] = next.splice(index, 1)
      next.splice(target, 0, section)
      return next
    })
  }

  function remove(section: CardSection) {
    const current = useStore.getState().sets.find(studySet => studySet.id === set.id)
    const count = current?.cards.filter(card => hasSectionContent(card, section)).length ?? 0
    const run = () => useStore.getState().removeSection(set.id, section.id)
    if (count === 0) return run()
    confirm({
      title: `Remove “${section.name || 'Untitled section'}”?`,
      body: `This removes the section’s content and review progress from ${plural(count, 'card')} in this set.`,
      run,
    })
  }

  return <section className="card card-pad mb24" aria-labelledby="set-sections-heading">
    <h2 className="h3 mb8" id="set-sections-heading">Custom sections</h2>
    <p className="hint mb12">Add optional fields for each card. Study a section on its own in Flashcards or Anki Study.</p>
    {sections.length > 0 && <div className="col g8 mb12">
      {sections.map((section, index) => <div className="row g8 wrap-flex section-editor-row" key={section.id}>
        <span className="hint row g4">{section.type === 'image' ? <><IImage size={14}/> Image</> : <><IPen size={14}/> Text</>}</span>
        <input className="input grow" maxLength={80} aria-label={`Section ${index + 1} name`}
          placeholder="Name this section" value={section.name}
          onChange={event => {
            const name = event.target.value
            change(current => current.map(item => item.id === section.id ? { ...item, name } : item))
          }}/>
        <div className="row g4">
          <button className="btn btn-ghost btn-icon btn-sm" type="button" aria-label={`Move section ${index + 1} up`}
            disabled={index === 0} onClick={() => move(section.id,-1)}><IUp size={14}/></button>
          <button className="btn btn-ghost btn-icon btn-sm" type="button" aria-label={`Move section ${index + 1} down`}
            disabled={index === sections.length - 1} onClick={() => move(section.id,1)}><IUp size={14} style={{transform:'rotate(180deg)'}}/></button>
          <button className="btn btn-ghost btn-icon btn-sm" type="button" aria-label={`Remove section ${index + 1}`}
            onClick={() => remove(section)}><ITrash size={14}/></button>
        </div>
      </div>)}
    </div>}
    <div className="row g8 wrap-flex">
      <button type="button" className="btn btn-sm" onClick={() => add('text')}><IPlus size={14}/> Add text section</button>
      <button type="button" className="btn btn-sm" onClick={() => add('image')}><IPlus size={14}/> Add image section</button>
    </div>
    {dialog}
  </section>
}

export function CardSectionFields({set, card, number}: {set: StudySet; card: Card; number: number}) {
  const sections = set.sections ?? []
  if (!sections.length) return null
  const count = sections.filter(section => hasSectionContent(card, section)).length
  return <details className="card-section-fields">
    <summary>Sections <span className="hint">· {count} of {sections.length} filled</span></summary>
    <div className="grid2 g12 mt12">
      {sections.map(section => {
        const label = section.name.trim() || 'Untitled section'
        const value = sectionValue(card, section)
        const change = (value?: string) => useStore.getState().setSectionValue(set.id, card.id, section.id, value)
        return <div key={section.id} className="card-section-field">
          {section.type === 'text'
            ? <label className="col">
                <span className="fw6 fs13">{label}</span>
                <AutoText className="cell-input" aria-label={`Card ${number} ${label}`} value={value}
                  placeholder="Optional" onChange={event => change(event.target.value)}/>
              </label>
            : <CardSideEditor label={label} number={number} image={value} onImage={change}/>}
        </div>
      })}
    </div>
  </details>
}
