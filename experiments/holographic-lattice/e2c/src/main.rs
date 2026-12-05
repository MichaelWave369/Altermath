//! Independent HL2B witness verifier. Synthetic fixture, not a trust service.
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::io::{self, Read};

const MAX_BYTES: usize = 16_384;
const ANCHOR: &str = "793d8e1372f357f03447575b066fb3f620478e0e879fe481a7f9a37227596b73";
const TIP: &str = "a043ea1ed8bde741243b83d6ae009c65060fbcd107b8c85f2b2c8476ae420e68";
// Pinned trusted configuration; never derived from submitted evidence.
const APPROVALS: [&str; 4] = [
    "e8372186f3126db58b77318751f08dfcfacbb593bc98daad4ea0bf3c814d0c75",
    "71960535a79302c0ceec44b48d48984f01892645acb637d9451c036b8ea943d8",
    "2ea1f4dfdcb9b1cbd6dcc0ba19f18ddc7a48fe11cdf16dcf403798b940bcc386",
    "ce305eb0e78c5c4d5afa96dd645ab778510f0beb0bbc726be6ce0f000e45b86b",
];

type Result<T> = std::result::Result<T, &'static str>;
type Pocket = (String, u16, u16);

#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
#[serde(deny_unknown_fields)]
struct Record {
    sequence: u16,
    epoch: u16,
    pockets: Vec<Pocket>,
    state_root: String,
    authority_root: String,
    history_root: String,
    checkpoint: String,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct Event {
    request: String,
    approval: String,
    sequence: u16,
    epoch: u16,
    pockets: Vec<Pocket>,
    state_root: String,
    authority_root: String,
    history_root: String,
    checkpoint: String,
}

impl Event {
    fn record(&self) -> Record {
        Record {
            sequence: self.sequence,
            epoch: self.epoch,
            pockets: self.pockets.clone(),
            state_root: self.state_root.clone(),
            authority_root: self.authority_root.clone(),
            history_root: self.history_root.clone(),
            checkpoint: self.checkpoint.clone(),
        }
    }
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct Evidence {
    schema: String,
    genesis: Record,
    events: Vec<Event>,
}

fn hash(tag: &str, body: &[u8]) -> [u8; 32] {
    let mut h = Sha256::new();
    h.update(b"HL2B/");
    h.update(tag.as_bytes());
    h.update([0u8]);
    h.update(body);
    h.finalize().into()
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect::<Vec<_>>().concat()
}

fn authority(epoch: u16) -> Result<&'static str> {
    match epoch {
        1 => Ok("epoch:1\nadmin:rotate\nori:427:set\nrelay:428:set"),
        2 => Ok("epoch:2\nadmin:rotate\nori:427:set\nori:428:set"),
        _ => Err("unknown policy"),
    }
}

#[derive(Clone)]
struct State {
    seq: u16,
    epoch: u16,
    pockets: Vec<Pocket>,
    history: [u8; 32],
}

impl State {
    fn genesis() -> Self {
        Self {
            seq: 0,
            epoch: 1,
            pockets: vec![("427".into(), 0, 6), ("428".into(), 0, 9), ("430".into(), 0, 12)],
            history: hash("history-empty", b""),
        }
    }

    fn record(&self) -> Result<Record> {
        let state_body = self.pockets.iter()
            .map(|(p, v, n)| format!("{p}:{v}:{n}"))
            .collect::<Vec<_>>().join("\n");
        let state_root = hex(&hash("state", state_body.as_bytes()));
        let authority_root = hex(&hash("authority", authority(self.epoch)?.as_bytes()));
        let history_root = hex(&self.history);
        let body = format!("lab|{}|{}|{state_root}|{authority_root}|{history_root}", self.seq, self.epoch);
        Ok(Record {
            sequence: self.seq,
            epoch: self.epoch,
            pockets: self.pockets.clone(),
            state_root,
            authority_root,
            history_root,
            checkpoint: hex(&hash("checkpoint", body.as_bytes())),
        })
    }
}

fn number(s: &str) -> Result<u16> {
    if s.is_empty() || s.len() > 4 || !s.bytes().all(|b| b.is_ascii_digit())
        || (s.len() > 1 && s.starts_with('0')) {
        return Err("noncanonical number");
    }
    s.parse().map_err(|_| "number")
}

fn transition(state: &State, raw: &str, approved: &[&str]) -> Result<State> {
    if raw.len() > 256 || !raw.is_ascii() {
        return Err("request size/type");
    }
    let fields = raw.split('|').collect::<Vec<_>>();
    let [schema, seq, epoch, actor, op, path, expected, value, prior] = fields.as_slice()
        else { return Err("field count") };
    if *schema != "HL2B" || !matches!(*actor, "relay" | "ori" | "admin")
        || !matches!(*op, "set" | "rotate")
        || !(*path == "-" || (path.len() == 3 && path.bytes().all(|b| (b'0'..=b'8').contains(&b))))
        || prior.len() != 64 || !prior.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)) {
        return Err("encoding");
    }
    let (seq, epoch, expected, value) = (number(seq)?, number(epoch)?, number(expected)?, number(value)?);
    if seq != state.seq.checked_add(1).ok_or("sequence exhausted")? || seq > 64
        || *prior != state.record()?.checkpoint {
        return Err("stale/replay/sequence");
    }
    if epoch != state.epoch {
        return Err("epoch");
    }
    let mut next = state.clone();
    match *op {
        "set" => {
            let granted = matches!((epoch, *actor, *path),
                (1 | 2, "ori", "427") | (1, "relay", "428") | (2, "ori", "428"));
            if !granted { return Err("authority"); }
            let (_, version, old_value) = next.pockets.iter_mut()
                .find(|(p, _, _)| p.as_str() == *path).ok_or("path")?;
            if *version != expected || expected >= 9999 {
                return Err("version");
            }
            *version += 1;
            *old_value = value;
        }
        "rotate" => {
            if *actor != "admin" || *path != "-" || expected != epoch || value != epoch + 1 {
                return Err("rotation authority/encoding");
            }
            authority(value)?;
            next.epoch = value;
        }
        _ => return Err("op"),
    }
    let approval = hex(&hash("approval", raw.as_bytes()));
    if !approved.contains(&approval.as_str()) { return Err("approval"); }
    let mut history_input = [0u8; 64];
    history_input[..32].copy_from_slice(&state.history);
    history_input[32..].copy_from_slice(&hash("event", raw.as_bytes()));
    next.history = hash("history", &history_input);
    next.seq = seq;
    Ok(next)
}

fn verify(input: &[u8]) -> Result<Record> {
    if input.len() > MAX_BYTES || !input.is_ascii() {
        return Err("evidence size/encoding");
    }
    // Serde structs can also accept positional sequences. Require object-shaped
    // records first; the typed parse below still rejects duplicate keys.
    let shape: serde_json::Value = serde_json::from_slice(input).map_err(|_| "JSON schema")?;
    if !shape.is_object() || !shape["genesis"].is_object()
        || !shape["events"].as_array().is_some_and(|events| events.iter().all(|e| e.is_object())) {
        return Err("JSON object shape");
    }
    let evidence: Evidence = serde_json::from_slice(input).map_err(|_| "JSON schema")?;
    if evidence.schema != "HL2B" || evidence.events.len() != APPROVALS.len() {
        return Err("schema/event count");
    }
    let mut state = State::genesis();
    let genesis = state.record()?;
    if genesis.checkpoint != ANCHOR || genesis != evidence.genesis {
        return Err("genesis");
    }
    for event in evidence.events {
        let approval = hex(&hash("approval", event.request.as_bytes()));
        if approval != event.approval { return Err("witness approval mismatch"); }
        state = transition(&state, &event.request, &APPROVALS)?;
        if state.record()? != event.record() { return Err("witness record mismatch"); }
    }
    let record = state.record()?;
    if record.checkpoint != TIP { return Err("trusted tip"); }
    Ok(record)
}

fn run() -> std::result::Result<(), Box<dyn std::error::Error>> {
    let mut data = Vec::new();
    io::stdin().take((MAX_BYTES + 1) as u64).read_to_end(&mut data)?;
    match verify(&data) {
        Ok(record) => {
            println!("HL2B VERIFIED: sequence={} epoch={} checkpoint={}", record.sequence, record.epoch, record.checkpoint);
            Ok(())
        }
        Err(reason) => Err(reason.into()),
    }
}

fn main() {
    if let Err(error) = run() {
        eprintln!("HL2B REFUSED: {error}");
        std::process::exit(1);
    }
}

#[cfg(test)]
mod tests;
