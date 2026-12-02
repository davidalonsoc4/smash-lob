import { describe, expect, it } from "vitest"
import { filterPickerPeople } from "@/lib/personalMatchPeople"
import type { PersonalMatchPerson } from "@/lib/personalMatches"

const person = (key: string, displayName: string, extra: Partial<PersonalMatchPerson> = {}): PersonalMatchPerson => ({ key, displayName, avatarUrl: null, sourceLeagueNames: [], isSelf: false, ...extra })
const people = [
  person("me", "Yo", { isSelf: true }),
  person("a", "Unai García", { isFriend: true, isFavorite: true, handle: "unai_garcia", sourceLeagueNames: ["Liga Norte"] }),
  person("b", "Marta Prueba", { isFriend: true, handle: "marta_prueba" }),
  person("c", "Diego Blanco", { handle: "diego_blanco", sourceLeagueNames: ["Liga Norte"] }),
]

describe("friendly player picker list", () => {
  it("starts with the favourites, or everyone when there are none", () => {
    expect(filterPickerPeople(people, "").map((item) => item.key)).toEqual(["a"])
    expect(filterPickerPeople(people.map((item) => ({ ...item, isFavorite: false })), "").map((item) => item.key)).toEqual(["a", "b", "c"])
  })

  it("searches everyone by name, league or @username, never listing the person themselves", () => {
    expect(filterPickerPeople(people, "diego").map((item) => item.key)).toEqual(["c"])
    expect(filterPickerPeople(people, "liga norte").map((item) => item.key)).toEqual(["a", "c"])
    expect(filterPickerPeople(people, "@marta").map((item) => item.key)).toEqual(["b"])
    expect(filterPickerPeople(people, "@liga")).toEqual([])
    expect(filterPickerPeople(people, "yo")).toEqual([])
  })
})
