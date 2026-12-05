# E2A — bounded authenticated-transition model

Status: SYNTHETIC / unsigned / authority NONE. Based on merged E1 commit c8b240160f470e4172da85b12481164482b5b769. This is the first slice of E2, not full E2 completion. No actual identities, keys, encryption, signatures, policy service, durable recovery or live agents. The actor strings are labels only.

## Protocol

A fixed synthetic namespace lab contains two three-digit base-nine pocket paths, 427 and 428. Initial state: 427=(version 0,value 6), 428=(version 0,value 9). The sole policy grants label relay the set operation on 428 at epoch 1. The only approved request changes 428 to value 27, sequence 1, expected version 0, and binds the genesis checkpoint. The trusted approval digest is computed from the prescribed fixture in Python and independently pinned in the Node verifier; it is not accepted from submitted evidence. The exact approval substitutes for an intent/approval contract in this model only.

Request wire format: ASCII HL2A|sequence|epoch|actor|path|expected_version|value|prior_checkpoint. Integer fields use canonical unsigned decimal, max four digits, no leading zeros; sequence is positive, epoch exactly 1; path exactly three digits 0–8. Actor is relay or ori. Prior checkpoint is 64 lowercase hexadecimal digits. Maximum input 4096 bytes. Operation is implicitly set; no generic execution. Unknown/malformed inputs refused. Fixture wire is three LF-terminated lines: genesis digest, request, resulting checkpoint digest.

Digest function SHA-256 over ASCII HL2A/ + tag + NUL + body. State body is lexicographically sorted path:version:value records joined by LF, no terminal LF. Authority body is fixed actor=relay;path=428;action=set;epoch=1. Initial history uses tag history-empty and empty body. Each accepted transition hashes the raw request with tag event; history hashes concatenated 32-byte old history and 32-byte event digest with tag history. Checkpoint body lab|sequence|1|state_root|authority_root|history_root (lowercase hex roots). Approval tag approval binds raw canonical request. Separate domain tags are used for state, authority, history-empty, event, history, checkpoint and approval.

Python model returns a new state, history and sequence, never mutating the supplied state. Node independently checks the fixed three-line artifact using the pinned anchor and approval, recomputes both checkpoints, and refuses extra or malformed lines. Both use standard-library hashing. This is cross-language reproduction, not independent external review. The model is bounded to trusted in-memory genesis and policy inputs. No cryptographic origin or confidentiality is established by public hashes.

## Run (from this directory)
```sh
python -m unittest -v test_model
python model.py > candidate.txt
node verify.mjs candidate.txt
node --test verify.test.mjs
```

CI compares generated fixture bytes to the committed fixture and exercises both test suites. The test cases cover exact approval, wrong actor, sibling path, stale state/version, sequence/epoch, replay, malformed encoding, size and tampered checkpoint. Some Python negative tests supply a synthetic approval for the changed request specifically to isolate the mandatory policy/authority checks.

## Next gates

E2B: generalized bounded schema and multiple independent transitions; canonical policy changes; version/epoch rollover; trusted anchor persistence; atomic journal with interruption injection at each boundary. E2C: independent native Rust verifier and adversarial corpus, then serialized-cost measurements. Rust was deferred in E2A because the local environment does not have rustc; Node is an interim cross-language witness, not a substitute for the Rust gate. No production providers or cryptographic security claims. E1 source/report unchanged. Independent review before promotion or further integration.
