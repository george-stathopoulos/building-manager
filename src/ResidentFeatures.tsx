import {useState} from 'react';
import {money} from './accounting';

export type FuelPeriodView={start:string;end:string;hours:number;liters:number;cost_cents:number};
export type FuelOpeningView={as_of:string;deposited_cents:number;estimated_consumed_cents:number;note:string};
export type FuelLegacyView={as_of:string;reported_deposited_cents:number;reported_estimated_consumed_cents:number};
export type FuelCreditLotView={kind:'opening'|'deposit';date:string;amount_cents:number;remaining_cents:number;price_cents_per_liter:number};
export type FuelAccountView={
 apartment_code:string;opening:FuelOpeningView|null;legacy:FuelLegacyView|null;deposits_cents:number|null;
 estimated_cost_cents:number;estimated_balance_cents:number|null;hours:number;estimated_liters:number;
 estimated_hourly_cost_cents:number|null;remaining_hours:number|null;credit_liters?:number|null;credit_lots?:FuelCreditLotView[];shared_with?:string[];periods:FuelPeriodView[];historical_periods:FuelPeriodView[];historical_hours:number;historical_liters:number;historical_cost_cents:number;historical_arrears_cents:number;warnings:string[];
};
export type FuelResponse={
 settlement:{settled_through:string;historical_arrears_cents:number;credit_status:string};settings:{liters_per_cm:number;price_cents_per_liter:number};accounts:FuelAccountView[];
 excluded:string[];period_count:number;inventory_price_cents_per_liter?:number|null;inventory_price_estimated?:boolean;note:string;
};
export type AnnouncementView={
 id:string;title:string;body:string;published_at:string;created_at:string;archived_at:string|null;read:boolean;
};
export type AnnouncementsResponse={announcements:AnnouncementView[];unread_count:number};
const dateGreek=(date:string)=>new Date(date+'T12:00:00').toLocaleDateString('el-GR');
const fmtHours=(hours:number)=>hours.toLocaleString('el-GR',{maximumFractionDigits:2})+' ώρες';

function FuelLotStatus({lots,sharedWith=[]}:{lots:FuelCreditLotView[];sharedWith?:string[]}){
 const liters=(cents:number,price:number)=>(cents/price).toLocaleString('el-GR',{maximumFractionDigits:1})+' L';
 const eurosPerLiter=(price:number)=>(price/100).toLocaleString('el-GR',{minimumFractionDigits:2,maximumFractionDigits:3})+' €/L';
 return <>{lots.filter(l=>l.price_cents_per_liter>0).map((l,i)=>{
  const state=l.remaining_cents<=0?'used':l.remaining_cents<l.amount_cents?'partial':'unused';
  return <div className="fuel-lot" key={l.date+i}><em className={'fuel-lot-badge fuel-lot-badge--'+state}>{state==='used'?'✓ Έχει χρησιμοποιηθεί':state==='partial'?'Απομένουν '+money(l.remaining_cents):'Δεν έχει χρησιμοποιηθεί'}</em>
   <span>{lots.length>1&&money(l.amount_cents)+' ('+dateGreek(l.date)+'): '}{state!=='partial'?liters(l.amount_cents,l.price_cents_per_liter):liters(l.remaining_cents,l.price_cents_per_liter)+' από '+liters(l.amount_cents,l.price_cents_per_liter)} με {l.kind==='opening'?'την παλιά τιμή ':''}{eurosPerLiter(l.price_cents_per_liter)}{sharedWith.length>0&&' · μαζί με '+sharedWith.join(', ')}</span></div>;
 })}</>;
}

export function FuelAccountSummary({account,compact=false,heatingShare}:{account:FuelAccountView|null|undefined;compact?:boolean;heatingShare?:number}){
 if(!account)return <p className="muted">Δεν υπάρχουν ακόμη στοιχεία κατανάλωσης θέρμανσης.</p>;
 const creditLiters=account.credit_liters??null;
 return <div className="fuel-account-summary"><p className="fuel-settled-banner">Ιστορική περίοδος: κλειστή · Δεν μεταφέρονται παλαιές οφειλές</p>
  {heatingShare!==undefined&&<p className="fuel-settled-banner"><strong>Συντελεστής θέρμανσης {account.apartment_code}: {heatingShare.toLocaleString("el-GR",{maximumFractionDigits:2})}%</strong> · Χρησιμοποιείται μαζί με τις ώρες λειτουργίας για τον επιμερισμό του πετρελαίου. Δεν χρησιμοποιείται για τα κοινόχρηστα.</p>}
  <div className="fuel-metrics">
   <article><small>Μεταφερόμενη πίστωση θέρμανσης</small><strong>{account.opening?money(Math.max(0,account.opening.deposited_cents-account.opening.estimated_consumed_cents)):'—'}</strong><span>{account.opening?'Πίστωση από το ιστορικό αρχείο, προς συμφωνία με τα πραγματικά παραστατικά':'Δεν έχει επιβεβαιωθεί αρχική πίστωση'}</span><FuelLotStatus lots={(account.credit_lots||[]).filter(l=>l.kind==='opening')} sharedWith={account.shared_with}/></article>
   <article><small>Νέες καταθέσεις</small><strong>{account.opening&&account.deposits_cents!==null?money(Math.max(0,account.deposits_cents-account.opening.deposited_cents)):'—'}</strong><span>Πληρωμές μετά τη μεταφορά υπολοίπου</span><FuelLotStatus lots={(account.credit_lots||[]).filter(l=>l.kind==='deposit')} sharedWith={account.shared_with}/></article>
   <article><small>Εκτιμώμενη νέα κατανάλωση (€)</small><strong>{money(account.estimated_cost_cents)}</strong><span>Εκτίμηση από κατανάλωση, όχι τιμολόγιο</span></article>
   <article><small>Υπόλοιπο πίστωσης θέρμανσης</small><strong>{account.estimated_balance_cents===null?'—':money(account.estimated_balance_cents)}</strong><span>{account.estimated_balance_cents===null?'Απαιτείται επιβεβαίωση αρχικού υπολοίπου':account.estimated_balance_cents<0?'Η εκτιμώμενη κατανάλωση ξεπερνά τις καταθέσεις. Εκτίμηση, όχι τιμολόγιο':'Μεταφερόμενη πίστωση + νέες πληρωμές − εκτιμώμενη νέα κατανάλωση'}</span></article>
   <article><small>Εκτιμώμενες ώρες που απομένουν</small><strong>{account.remaining_hours===null?'—':fmtHours(account.remaining_hours)}</strong><span>Από τα λίτρα της πίστωσης και την εκτιμώμενη κατανάλωση ανά ώρα</span></article>
   <article><small>Εκτιμώμενα λίτρα που καλύπτει η πίστωση</small><strong>{creditLiters===null?'—':creditLiters.toLocaleString('el-GR',{maximumFractionDigits:2})+' L'}</strong><span>{creditLiters===null?'Δεν υπάρχει επιβεβαιωμένη πίστωση':'Κάθε ποσό μετατρέπεται σε λίτρα με την τιμή αγοράς του: πρώτα το παλιό πετρέλαιο, μετά το νέο. Εκτίμηση.'}</span></article>
   <article><small>Νέες ώρες λειτουργίας</small><strong>{fmtHours(account.hours)}</strong><span>Μόνο διαφορές μεταξύ ενδείξεων</span></article>
   <article><small>Νέα εκτιμώμενα λίτρα</small><strong>{account.estimated_liters.toLocaleString('el-GR',{maximumFractionDigits:2})} L</strong><span>Λίτρα που καταναλώθηκαν στη νέα περίοδο, όχι λίτρα που απομένουν από την πίστωση</span></article>
  </div>
  {!account.opening&&<p className="fuel-amber">Το ιστορικό πετρέλαιο έχει εξοφληθεί. Τυχόν αχρησιμοποίητη πίστωση χρειάζεται ξεχωριστή συμφωνία. Οι εκτιμήσεις κατανάλωσης εμφανίζονται, όχι όμως υποθετική πίστωση ή οφειλή.</p>}
  {!compact&&<details className="fuel-period-details"><summary>Εξοφλημένη ιστορική κατανάλωση ({account.historical_periods.length} περίοδοι)</summary><p className="muted">Ιστορική εκτίμηση: {account.historical_hours.toLocaleString('el-GR')} ώρες · {account.historical_liters.toLocaleString('el-GR')} λίτρα · {money(account.historical_cost_cents)}. Καμία εκκρεμής οφειλή.</p></details>}
  {!compact&&<details className="fuel-period-details"><summary>Αναλυτική εκτίμηση ανά περίοδο ({account.periods.length})</summary>
   <div className="table-wrap"><table><thead><tr><th>Περίοδος</th><th>Ώρες</th><th>Λίτρα (εκτ.)</th><th>Κόστος (εκτ.)</th></tr></thead>
    <tbody>{account.periods.map(p=><tr key={p.start+'|'+p.end}><td>{dateGreek(p.start)} – {dateGreek(p.end)}</td><td>{p.hours.toLocaleString('el-GR',{maximumFractionDigits:2})}</td><td>{p.liters.toLocaleString('el-GR',{maximumFractionDigits:2})}</td><td>{money(p.cost_cents)}</td></tr>)}</tbody></table></div>
  </details>}
  {!compact&&account.warnings.length>0&&<p className="fuel-amber">Απαιτείται έλεγχος ορισμένων περιόδων: {account.warnings.join(' · ')}</p>}
 </div>;
}

export function HeatingFaq(){
 return <div>  <section className="fuel-faq" aria-label="Συχνές ερωτήσεις θέρμανσης">
   <h3>Θέρμανση και πετρέλαιο</h3>
   <p className="muted">Οι ώρες, τα λίτρα και τα ποσά κατανάλωσης είναι εκτιμήσεις βάσει διαθέσιμων μετρήσεων. Η πίστωση τηρείται σε ευρώ.</p>
   <details className="fuel-period-details"><summary>Ποιος είναι ο συντελεστής μου και πώς βγαίνει η χρέωση πετρελαίου;</summary><p>Κάθε διαμέρισμα έχει συντελεστή θέρμανσης. Σταθμισμένες ώρες = ώρες λειτουργίας του διαμερίσματος στην περίοδο × συντελεστής θέρμανσης. Μερίδιο λίτρων = συνολικά λίτρα περιόδου × σταθμισμένες ώρες διαμερίσματος ÷ άθροισμα σταθμισμένων ωρών όλων. Η χρέωση είναι το μερίδιο λίτρων επί την τιμή του πετρελαίου που έχει προπληρώσει το διαμέρισμα.</p><p>Παράδειγμα: Α3 με 10 ώρες και 16,75% έχει 1,675 σταθμισμένες ώρες. Αν το άθροισμα της πολυκατοικίας είναι 10 και κάηκαν 100 λίτρα, στο Α3 αναλογούν 16,75 λίτρα. Αν το πετρέλαιό του αγοράστηκε 1,25 €/L, η χρέωση είναι 20,94 €.</p></details>

   <details className="fuel-period-details"><summary>Πώς υπολογίζεται το υπόλοιπό μου;</summary><p>Μεταφερόμενη πίστωση + νέες καταθέσεις − κόστος νέας κατανάλωσης. Η μεταφερόμενη πίστωση κρατά την παλιά τιμή πετρελαίου και κάθε νέα κατάθεση την τιμή της παράδοσης που πλήρωσε. Καταναλώνεται πρώτα το παλαιότερο. Η εξοφλημένη ιστορική κατανάλωση δεν χρεώνεται ξανά.</p></details>
   <details className="fuel-period-details"><summary>Αν καταθέσω 250 €, προστίθενται στην υπάρχουσα πίστωση;</summary><p>Ναι, μόλις καταχωριστεί η πληρωμή. Για παράδειγμα, πίστωση 59,67 € και κατάθεση 250 € δίνουν 309,67 € πριν από νέα κατανάλωση. Η κατάθεση αντιστοιχεί στην πλησιέστερη ημερολογιακά παράδοση: 250 € με 1,25 €/L καλύπτουν 200 λίτρα.</p></details>
   <details className="fuel-period-details"><summary>Γιατί αλλάζουν τα λίτρα που καλύπτει η πίστωση;</summary><p>Μειώνονται με την κατανάλωση και αυξάνονται με τις καταθέσεις. Κάθε ποσό διαιρείται με τη δική του τιμή αγοράς, όχι με μέση τιμή. Το παλιό απόθεμα αποτιμάται με τις καταχωρισμένες αγορές του. Πρόκειται για λογιστικό υπολογισμό, όχι για χωριστή ποσότητα μέσα στη δεξαμενή.</p></details>
   <details className="fuel-period-details"><summary>Αν αγοράσουμε πετρέλαιο με 1,47 €/L, τι αλλάζει;</summary><p>Όσοι έχουν πίστωση από παλαιότερο πετρέλαιο συνεχίζουν να το χρεώνονται με την παλιά τιμή μέχρι να τελειώσει. Οι καταθέσεις για τη νέα παράδοση χρεώνονται με 1,47 €/L. Όποιος εξαντλήσει την πίστωσή του χρεώνεται με την τιμή της τελευταίας παράδοσης.</p></details>
   <details className="fuel-period-details"><summary>Πώς υπολογίζονται η κατανάλωση και οι χρεώσεις;</summary><p>Συγκρίνονται οι διαδοχικές ενδείξεις της δεξαμενής και των ωρομετρητών όλων των διαμερισμάτων, μαζί με τις παραδόσεις πετρελαίου. Η συνολική ποσότητα υπολογίζεται από τη μεταβολή της στάθμης, τη μετατροπή εκατοστών σε λίτρα και τις παραδόσεις. Τα λίτρα που χρεώνονται κατανέμονται με τις ώρες και τον συντελεστή θέρμανσης. Τα «Νέα εκτιμώμενα λίτρα» στην οθόνη κατανέμονται μόνο με τις ώρες, γι’ αυτό μπορεί να διαφέρουν.</p></details>
   <details className="fuel-period-details"><summary>Γιατί οι ώρες που απομένουν είναι εκτίμηση;</summary><p>Προκύπτουν από τα λίτρα της πίστωσης και την εκτιμώμενη κατανάλωση ανά ώρα για το διαμέρισμα, με βάση διαθέσιμες μετρήσεις και τον συντελεστή του. Η πραγματική κατανάλωση και η τιμή καυσίμου μπορεί να διαφέρουν. Η πρόβλεψη ανανεώνεται όταν καταχωρίζονται νέες πλήρεις μετρήσεις, χωρίς να απαιτείται εβδομαδιαία καταγραφή.</p></details>
   <details className="fuel-period-details"><summary>Πότε ενημερώνονται τα στοιχεία και τι γίνεται αν λείπει μέτρηση;</summary><p>Οι μετρήσεις μπορούν να γίνονται εβδομαδιαία, μηνιαία ή σε ακανόνιστα διαστήματα. Οι νέες καταθέσεις εμφανίζονται μετά την καταχώρισή τους. Η νέα κατανάλωση υπολογίζεται όταν υπάρχουν έγκυρες διαδοχικές μετρήσεις δεξαμενής και ωρομετρητών. Περίοδοι με ελλιπή ή ασύμβατα στοιχεία εξαιρούνται από την εκτίμηση και επισημαίνονται για έλεγχο.</p></details>
   <details className="fuel-period-details"><summary>Είναι το εμφανιζόμενο ποσό οριστικός λογαριασμός;</summary><p>Όχι. Οι υπολογισμοί κατανάλωσης και οι προβλέψεις είναι ενημερωτικές εκτιμήσεις. Η οριστική συμφωνία γίνεται με τις πραγματικές μετρήσεις, τις καταθέσεις και τα παραστατικά αγοράς πετρελαίου.</p></details>
  </section>
   <section aria-label="Κοινόχρηστα και πληρωμές"><h3>Κοινόχρηστα και πληρωμές</h3>
   <details className="fuel-period-details"><summary>Πού βλέπω τα κοινόχρηστά μου;</summary><p>Επιλέξτε «Κοινόχρηστα» από το μενού της εφαρμογής. Εκεί εμφανίζονται οι χρεώσεις ανά μήνα και η κατάσταση των πληρωμών του διαμερίσματός σας.</p></details>
   <details className="fuel-period-details"><summary>Πώς κατανέμονται τα κοινόχρηστα;</summary><p>Το ποσό κάθε κοινής δαπάνης μοιράζεται ισόποσα στα διαμερίσματα που συμμετέχουν στη συγκεκριμένη χρέωση, χωρίς χρήση συντελεστή θέρμανσης. Παράδειγμα: 60 € σε 6 διαμερίσματα = 10 € ανά διαμέρισμα.</p></details>
   <details className="fuel-period-details"><summary>Πώς δηλώνω ότι πλήρωσα κοινόχρηστα;</summary><p>Ανοίξτε τα «Κοινόχρηστα», βρείτε τη χρέωση του μήνα και πατήστε «Ναι, τα πλήρωσα», εφόσον υπάρχει διαθέσιμο το κουμπί. Η δήλωση αποστέλλεται για επιβεβαίωση στον ιδιοκτήτη και στη διαχείριση· δεν αποτελεί αυτόματη επιβεβαίωση είσπραξης.</p></details>
   <details className="fuel-period-details"><summary>Τι κάνω αν βλέπω λάθος ποσό ή πληρωμή;</summary><p>Στείλτε ιδιωτικό μήνυμα στον διαχειριστή, αναφέροντας το διαμέρισμα, τον μήνα και το ποσό που χρειάζεται έλεγχο. Μην καταχωρίζετε νέα πληρωμή για να διορθώσετε μια παλιά.</p></details></section>
   <section aria-label="Επικοινωνία και ειδοποιήσεις"><h3>Επικοινωνία και ειδοποιήσεις</h3>
   <details className="fuel-period-details"><summary>Πώς στέλνω μήνυμα στον διαχειριστή;</summary><p>Ανοίξτε «Νέα & Ειδοποιήσεις» → «Μήνυμα προς διαχειριστή», συμπληρώστε θέμα και μήνυμα και πατήστε αποστολή. Το μήνυμα είναι ιδιωτικό, όχι δημόσια ανακοίνωση.</p></details>
   <details className="fuel-period-details"><summary>Πού βρίσκω την απάντηση του διαχειριστή;</summary><p>Επιστρέψτε στο «Νέα & Ειδοποιήσεις» → «Μήνυμα προς διαχειριστή» για να δείτε το ιστορικό της επικοινωνίας και τυχόν απάντηση.</p></details>
   <details className="fuel-period-details"><summary>Πού βρίσκω τις ανακοινώσεις της πολυκατοικίας;</summary><p>Ανοίξτε «Νέα & Ειδοποιήσεις» → «Νέα πολυκατοικίας». Οι προσωπικές ενημερώσεις εμφανίζονται χωριστά στις «Οι ειδοποιήσεις μου».</p></details>
   <details className="fuel-period-details"><summary>Πού βλέπω ειδοποιήσεις για πληρωμές;</summary><p>Ανοίξτε «Νέα & Ειδοποιήσεις» → «Οι ειδοποιήσεις μου». Εκεί εμφανίζονται οι προσωπικές ενημερώσεις, όπως η εξέλιξη δηλώσεων πληρωμής.</p></details></section>
</div>;
}
export function AnnouncementFeed({items,isAdmin,onRead,onArchive,onDelete}:{
 items:AnnouncementView[];isAdmin:boolean;onRead:(id:string)=>void;onArchive:(id:string)=>void;onDelete:(id:string)=>void;
}){
 const [expanded,setExpanded]=useState<string|null>(null);
 const visible=items.filter(a=>isAdmin||!a.archived_at);
 return <div className="announcement-feed">
  {visible.map(a=><article key={a.id} className={'announcement-entry '+(!a.read?'announcement-entry--unread':'')}>
   <button type="button" className="announcement-trigger" aria-expanded={expanded===a.id} onClick={()=>{setExpanded(v=>v===a.id?null:a.id);if(!a.read)onRead(a.id);}}>
    <span className="announcement-icon" aria-hidden="true">▣</span>
    <span className="announcement-heading"><strong>{a.title}</strong><small>{new Date(a.published_at).toLocaleDateString('el-GR',{day:'numeric',month:'long',year:'numeric'})}</small></span>
    {!a.read&&<span className="unread-dot" role="img" aria-label="Νέα ανακοίνωση"/>}
    {a.archived_at&&<span className="muted">Αρχειοθετημένη</span>}<span className="announcement-chevron" aria-hidden="true">{expanded===a.id?'⌃':'⌄'}</span>
   </button>
   {expanded===a.id&&<div className="announcement-body"><p>{a.body}</p>{isAdmin&&<div className="announcement-admin-actions">{!a.archived_at&&<button type="button" onClick={()=>onArchive(a.id)}>Αρχειοθέτηση</button>}<button type="button" className="announcement-delete-button" onClick={()=>onDelete(a.id)}>Διαγραφή οριστικά</button></div>}</div>}
  </article>)}
  {!visible.length&&<p className="muted">Δεν υπάρχουν ανακοινώσεις ακόμη.</p>}
 </div>;
}
