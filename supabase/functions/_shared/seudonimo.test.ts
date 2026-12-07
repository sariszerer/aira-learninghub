import { describe, it, expect } from 'vitest'
import { crearClaves } from './seudonimo.ts'

const ninos = [
  { id: 'a', name: 'Ana', lastName: 'Pérez' },
  { id: 'b', name: 'Beto', lastName: 'Ríos' },
  { id: 'c', name: 'Ana', lastName: 'Sosa' },
]
const c = crearClaves(ninos)

describe('crearClaves', () => {
  it('da una clave estable por niño, en orden de id', () => {
    expect(c.clave('a')).toBe('[N01]')
    expect(c.clave('c')).toBe('[N03]')
  })
  it('cambia el nombre completo por su clave, con o sin tildes y mayúsculas', () => {
    expect(c.aClaves('¿Qué le falta a ana perez?')).toBe('¿Qué le falta a [N01]?')
  })
  it('un nombre repetido no se cambia (la IA debe preguntar cuál)', () => {
    expect(c.aClaves('¿Y Ana?')).toBe('¿Y Ana?')
  })
  it('un nombre único sí se cambia, y un apellido único también', () => {
    expect(c.aClaves('Beto y Sosa')).toBe('[N02] y [N03]')
  })
  it('no toca una palabra que solo contiene el nombre', () => {
    expect(c.aClaves('Mariana y Betonera')).toBe('Mariana y Betonera')
  })
  it('devuelve los nombres en la respuesta, con o sin corchetes', () => {
    expect(c.aNombres('[N02] no subió nada; N03 tampoco.')).toBe('Beto Ríos no subió nada; Ana Sosa tampoco.')
  })
  it('una clave que no existe se deja como está', () => {
    expect(c.aNombres('[N99]')).toBe('[N99]')
  })
  it('sin niños no cambia nada', () => {
    const v = crearClaves([])
    expect(v.aClaves('hola Ana')).toBe('hola Ana')
  })
})
