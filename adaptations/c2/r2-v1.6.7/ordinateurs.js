  const [machine,destination]=d.querySelectorAll('select')
  const current=d.querySelector('[data-current-ou]')
  const buttons=d.querySelectorAll('.content .row button')
  function display(){
   const entry=data.memberships.find(m=>m.machineId===machine.value)
   current.textContent=!machine.value?'Sélectionnez un ordinateur.':!entry?'État indisponible.':
    !entry.joined?'Hors du domaine':entry.ouId?'Unité actuelle · '+path(entry.ouId):'Racine du domaine'
   destination.disabled=!entry?.joined
   destination.value=entry?.ouId||''
   buttons[0].disabled=!entry||entry.joined
   buttons[1].disabled=buttons[2].disabled=!entry?.joined
  }
  machine.onchange=display
  display()
