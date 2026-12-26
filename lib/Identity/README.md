# Identity Module (Decentralized Identity Management)

## Overview
The Identity module serves as the core "Passport and Visa Center" of the system. It is responsible for managing the user's proof of identity, generating asymmetric cryptographic keypairs (Ed25519/X25519), and handling identity verification and recovery. All point-to-point E2EE (End-to-End Encryption) symmetric keys are derived through Diffie-Hellman (DH) key exchanges orchestrated by this module.

## Core Features

1. **Decentralized ID Generation**
   - Uses the `Converter` (Ed25519) to generate a local asymmetric public/private keypair.
   - Calculates a voiceprint hash via LSH (Locally Sensitive Hashing), enabling a seamless "Voiceprint Recovery / Account Inheritance" mechanism in the future.

2. **Key Exchange and E2EE Foundation (Session Keys)**
   - Upon connecting to a new node, it receives the counterpart's public key (`peer_pubkey`).
   - Uses the local private key (`my_privkey`) and the peer's public key to perform X25519 (ECDH), calculating an exclusive AES-256-GCM Session Key.
   - The Session Key is cached in memory and persisted into `Storage`.

## Dependencies
- **Converter**: Used for all underlying cryptographic operations (Ed25519, X25519, BASE64).
- **Storage**: Used to load or write highly sensitive data, such as `my_privkey`, from/to SQLite.

## Usage
Generating a symmetric Session Key (Diffie-Hellman Exchange):
```xml
<send event="Identity.ComputeSessionKey">
    <param name="peer_id" expr="'peer123'"/>
    <param name="peer_pubkey" expr="'base64_pubkey_from_peer'"/>
</send>
```
This operation will automatically:
1. Trigger `Converter.X25519`
2. Save the resulting key to `Storage`
3. Dispatch the `<send event="P2PNetwork.SetKey">` event to inform the underlying P2P layer to begin encrypted communication.
