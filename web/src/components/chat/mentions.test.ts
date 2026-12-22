import { describe, expect, it } from "vitest"
import type { RawMentionOccurrence } from "@magnitudedev/sdk"
import { appendPosition, deleteMentionAtCaret, insertMention, mentionSegments, mentionsAfterEdit, shiftMentions, skillQueryAt } from "./mentions"

const skill = { occurrenceId: "s", attachment: { type: "mention_skill" as const, path: "/skills/house-style", name: "house-style" } }
const file = { occurrenceId: "f", attachment: { type: "mention_file" as const, path: "notes.md" } }

describe("inline mentions", () => {
  it("writes a skill as $name in place, followed by a space, with the caret after it", () => {
    const inserted = insertMention("look at $hou please", 8, 12, skill)
    expect(inserted.text).toBe("look at $house-style please")
    expect(inserted.mention.placement).toEqual({ _tag: "inline", start: 8, end: 20 })
    expect(inserted.caret).toBe(21)
    expect(inserted.text.slice(8, 20)).toBe("$house-style")
  })

  it("adds a mention from the + menu after the text, with a space when it needs one", () => {
    expect(appendPosition("")).toEqual({ text: "", at: 0 })
    expect(appendPosition("write to Priya")).toEqual({ text: "write to Priya ", at: 15 })
    expect(appendPosition("write to Priya ")).toEqual({ text: "write to Priya ", at: 15 })
    const { text, at } = appendPosition("write to Priya")
    expect(insertMention(text, at, at, skill).text).toBe("write to Priya $house-style ")
  })

  it("keeps mentions anchored when text changes around them and drops one whose text was edited", () => {
    const { text, mention } = insertMention("hi ", 3, 3, skill)
    const mentions: ReadonlyArray<RawMentionOccurrence> = [mention]
    const before = shiftMentions(text, `oh ${text}`, mentions)
    expect(before[0]!.placement).toEqual({ _tag: "inline", start: 6, end: 18 })
    expect(shiftMentions(text, `${text}and more`, mentions)).toEqual(mentions)
    expect(shiftMentions(text, text.replace("house", "hose"), mentions)).toEqual([])
    expect(shiftMentions(text, text, mentions)).toBe(mentions)
  })

  it("deletes a whole chip with one Backspace after it or one Delete before it", () => {
    const { text, mention } = insertMention("ask ", 4, 4, skill)
    expect(deleteMentionAtCaret(text, [mention], text.length, "Backspace")).toMatchObject({ text: "ask ", mentions: [], caret: 4 })
    expect(deleteMentionAtCaret(text, [mention], 16, "Backspace")).toMatchObject({ caret: 4 })
    expect(deleteMentionAtCaret(text, [mention], 4, "Backspace")).toBeUndefined()
    expect(deleteMentionAtCaret(text, [mention], 4, "Delete")).toMatchObject({ text: "ask ", mentions: [], caret: 4 })
    expect(deleteMentionAtCaret(text, [mention], 2, "Delete")).toBeUndefined()
  })

  it("keeps the next file as a chip when deleting the first of two adjacent file mentions", () => {
    const first = insertMention("", 0, 0, file)
    const second = insertMention(first.text, first.caret, first.caret, {
      occurrenceId: "other",
      attachment: { type: "mention_file", path: "todo.md" },
    })
    const mentions = [first.mention, second.mention]
    const expected = {
      text: "@todo.md ",
      mentions: [{ ...second.mention, placement: { _tag: "inline", start: 0, end: 8 } }],
      caret: 0,
    }
    expect(deleteMentionAtCaret(second.text, mentions, first.caret, "Backspace")).toEqual(expected)
    expect(deleteMentionAtCaret(second.text, mentions, 0, "Delete")).toEqual(expected)
  })

  it("opens the skill picker for $ at the start of any word, but not for money or inside words", () => {
    expect(skillQueryAt("$", 1, [])).toEqual({ start: 0, query: "" })
    expect(skillQueryAt("I want you to look at $hou", 26, [])).toEqual({ start: 22, query: "hou" })
    expect(skillQueryAt("it costs $5", 11, [])).toBeUndefined()
    expect(skillQueryAt("US$hou", 6, [])).toBeUndefined()
    expect(skillQueryAt("$house-style done", 17, [])).toBeUndefined()
    const { text, mention } = insertMention("", 0, 0, skill)
    expect(skillQueryAt(text.trim(), 12, [mention])).toBeUndefined()
  })

  it("splits the text into plain runs and chips for drawing", () => {
    const first = insertMention("read ", 5, 5, file)
    const second = insertMention(`${first.text}in `, `${first.text}in `.length, `${first.text}in `.length, skill)
    expect(mentionSegments(second.text, [first.mention, second.mention]).map((segment) => [segment.text, segment.mention?.occurrenceId ?? null])).toEqual([
      ["read ", null], ["@notes.md", "f"], [" in ", null], ["$house-style", "s"], [" ", null],
    ])
  })
  it("moves mentions after text inserted before them, as + inserts files at the caret, and drops one it splits", () => {
    const { text, mention } = insertMention("see ", 4, 4, file)
    expect(text.slice(4, 13)).toBe("@notes.md")
    expect(mentionsAfterEdit([mention], 0, 0, 7)[0]!.placement).toEqual({ _tag: "inline", start: 11, end: 20 })
    expect(mentionsAfterEdit([mention], text.length, text.length, 7)).toEqual([mention])
    expect(mentionsAfterEdit([mention], 6, 6, 7)).toEqual([])
  })
})
