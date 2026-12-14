import {offers} from './service.mjs'
import {ordinary} from './omsk.mjs'
const [kind,value]=process.argv.slice(2)
const result=kind==='catalog'?await offers(value):await (await ordinary(new URL('http://localhost/?group='+encodeURIComponent(value)))).json()
console.log(JSON.stringify(result))
