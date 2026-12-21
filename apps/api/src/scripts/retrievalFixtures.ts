// Each answer is an evidence span, independent of the storage IDs and split points.
const facts = [
    [
        "Relay",
        "Relay listens on port 7412.",
        "Relay port",
        "Where does the message forwarder accept connections?",
    ],
    [
        "Archive",
        "Archive snapshots expire after 36 days.",
        "Archive snapshots",
        "How long do we retain historical backups?",
    ],
    [
        "Cedar",
        "Cedar ships from the Bergen warehouse.",
        "Cedar warehouse",
        "Which town dispatches the wooden panels?",
    ],
    [
        "Orchid",
        "Orchid irrigation starts at dawn.",
        "Orchid irrigation",
        "When do we water the greenhouse flowers?",
    ],
    [
        "Beacon",
        "Beacon flashes violet during calibration.",
        "Beacon calibration",
        "What color signals that the light is being adjusted?",
    ],
    [
        "Harbor",
        "Harbor ferries depart from pier seven.",
        "Harbor pier",
        "Where should passengers board the boat?",
    ],
    [
        "Quartz",
        "Quartz requires a torque of 15 Nm.",
        "Quartz torque",
        "How tightly should I fasten the sensor?",
    ],
    [
        "Atlas",
        "Atlas maps use projection EPSG:32633.",
        "Atlas EPSG",
        "Which coordinate system is used for cartography?",
    ],
    [
        "Nimbus",
        "Nimbus rainfall is recorded hourly.",
        "Nimbus rainfall",
        "How frequently are precipitation readings taken?",
    ],
    [
        "Pine",
        "Pine tickets are triaged by Mira.",
        "Pine tickets",
        "Who handles support requests for the forestry project?",
    ],
    [
        "Delta",
        "Delta exports use semicolon delimiters.",
        "Delta delimiters",
        "Which punctuation separates fields in the river dataset?",
    ],
    [
        "Juniper",
        "Juniper accepts only FLAC recordings.",
        "Juniper FLAC",
        "What lossless audio format is allowed?",
    ],
    [
        "Sable",
        "Sable runs in region eu-west-2.",
        "Sable region",
        "Where is the dark theme service hosted?",
    ],
    [
        "Coral",
        "Coral sampling stops at 22 meters.",
        "Coral meters",
        "How deep can divers collect reef specimens?",
    ],
    [
        "Ember",
        "Ember alerts go to channel fire-watch.",
        "Ember alerts",
        "Where are overheating warnings posted?",
    ],
    [
        "Summit",
        "Summit hikers meet at the eastern gate.",
        "Summit hikers",
        "Which entrance is the rendezvous for climbers?",
    ],
    [
        "Drift",
        "Drift cache capacity is 512 MiB.",
        "Drift cache",
        "How much memory is reserved for temporary objects?",
    ],
    [
        "Copper",
        "Copper invoices are due on Fridays.",
        "Copper invoices",
        "On which weekday must the metal bills be paid?",
    ],
] as const

export const corpus = facts.flatMap(([name, answer], i) => {
    const notes = `## Revision log\n\n${"Changes require approval from the project team before publication. ".repeat(i % 4 === 0 ? 128 : 28)}`
    return [
        `# ${name} handbook\n\n${notes}\n\n## ${name} reference\n\n${answer}\n`,
        `# ${name} preview\n\nDraft settings for ${name} are pending review. Discard obsolete copies.`,
    ]
})

export const questions = facts.flatMap(([, answer, exact, paraphrase], index) => {
    const next = facts[(index + 1) % facts.length]!
    return [
        { query: exact, evidence: [answer], kind: "exact" },
        { query: paraphrase, evidence: [answer], kind: "paraphrase" },
        { query: `Find both ${exact} and ${next[2]}.`, evidence: [answer, next[1]], kind: "multi" },
    ]
})
for (const query of [
    "Lighthouse keeper salary",
    "Which violin is tuned?",
    "Cedar budget",
    "Atlas printing costs",
    "Harbor flight timetable",
    "Glacier melting point",
]) {
    questions.push({ query, evidence: [], kind: "absent" })
}
