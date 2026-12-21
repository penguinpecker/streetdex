//! StreetDex VRF Battle Arena. Concludes car card clashes with verifiable MagicBlock VRF randomness.
#![allow(unexpected_cfgs)]
use ephemeral_vrf_sdk::{
    consts::{
        program_identity_pda, scoped_vrf_identity_const, DEFAULT_QUEUE, IDENTITY, VRF_PROGRAM_ID,
    },
    instructions::{create_request_randomness_ix_const, RequestRandomnessParams},
    types::SerializableAccountMeta,
};
use solana_program::{
    account_info::AccountInfo, declare_id, entrypoint, entrypoint::ProgramResult,
    program::invoke_signed, program_error::ProgramError, pubkey::Pubkey, sysvar::slot_hashes,
};

declare_id!("dRMchHzayuRnvELaXRLMgXup6L2s8fcPSwffC4MfoM7");
entrypoint!(process_instruction);

const IDENTITY_PDA: ([u8; 32], u8) = program_identity_pda(&ID);
const ORACLE: [u8; 32] = scoped_vrf_identity_const(&ID).0;
const PENDING: u8 = 1;
const FULFILLED: u8 = 2;
// Layout (72 bytes):
// [0..32]  authority
// [32]     status (0=init, 1=pending, 2=fulfilled)
// [33]     my_car (0..6)
// [34]     opp_car (0..6)
// [35]     hp_a (0..100)
// [36]     hp_b (0..100)
// [37]     winner (0=player, 1=opponent)
// [38]     crit_a (0..15 VRF nitro roll)
// [39]     crit_b (0..15 VRF nitro roll)
// [40..72] 32-byte verifiable MagicBlock VRF output
const SIZE: usize = 72;
const CALLBACK: &[u8; 8] = b"SDVRF001";
const INVALID: ProgramError = ProgramError::InvalidInstructionData;

pub fn process_instruction(program: &Pubkey, accounts: &[AccountInfo], ix: &[u8]) -> ProgramResult {
    if *program != ID {
        return Err(ProgramError::IncorrectProgramId);
    }
    let [actor, state, extra @ ..] = accounts else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    if !actor.is_signer {
        return Err(ProgramError::MissingRequiredSignature);
    }
    if !state.is_writable || state.owner != program || state.data_len() != SIZE {
        return Err(ProgramError::InvalidAccountData);
    }
    let mut data = state.try_borrow_mut_data()?;

    // MagicBlock VRF Oracle Callback: [b"SDVRF001", rng: 32 bytes]
    if ix.starts_with(CALLBACK) {
        if actor.key.as_ref() != ORACLE || ix.len() != 40 || data[32] != PENDING {
            return Err(INVALID);
        }
        let rng = &ix[8..40];
        let crit_a = rng[0] % 16;
        let crit_b = rng[1] % 16;
        let total_a = u16::from(data[35]) + u16::from(crit_a);
        let total_b = u16::from(data[36]) + u16::from(crit_b);
        let winner = if total_a != total_b {
            if total_a > total_b { 0 } else { 1 }
        } else {
            rng[2] % 2
        };
        data[32] = FULFILLED;
        data[37] = winner;
        data[38] = crit_a;
        data[39] = crit_b;
        data[40..72].copy_from_slice(rng);
        return Ok(());
    }

    // Request VRF Battle Finish: [0, my_car, opp_car, hp_a, hp_b]
    let [0, my_car, opp_car, hp_a, hp_b] = ix else {
        return Err(INVALID);
    };
    if *my_car >= 7 || *opp_car >= 7 || *hp_a > 100 || *hp_b > 100 || data[32] != 0 {
        return Err(INVALID);
    }
    let [identity, queue, system, slots, vrf] = extra else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    if identity.key.as_ref() != IDENTITY_PDA.0
        || *queue.key != DEFAULT_QUEUE
        || *system.key != Pubkey::default()
        || *slots.key != slot_hashes::ID
        || *vrf.key != VRF_PROGRAM_ID
    {
        return Err(ProgramError::InvalidArgument);
    }

    data[..32].copy_from_slice(actor.key.as_ref());
    data[32] = PENDING;
    data[33] = *my_car;
    data[34] = *opp_car;
    data[35] = *hp_a;
    data[36] = *hp_b;
    drop(data);

    let mut seed = state.key.to_bytes();
    seed[0] ^= *my_car ^ *opp_car;
    let request = create_request_randomness_ix_const(
        RequestRandomnessParams {
            payer: *actor.key,
            oracle_queue: DEFAULT_QUEUE,
            callback_program_id: ID,
            callback_discriminator: CALLBACK.to_vec(),
            caller_seed: seed,
            accounts_metas: Some(vec![SerializableAccountMeta {
                pubkey: *state.key,
                is_signer: false,
                is_writable: true,
            }]),
            callback_args: None,
        },
        *identity.key,
    );
    invoke_signed(
        &request,
        &[
            actor.clone(),
            identity.clone(),
            queue.clone(),
            system.clone(),
            slots.clone(),
            vrf.clone(),
        ],
        &[&[IDENTITY, &[IDENTITY_PDA.1]]],
    )
}
