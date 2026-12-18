"""Run one fixed-input, reversible internal weight overlay on an isolated scorer."""
import contextlib
import hashlib

import torch
from safetensors.torch import load

TARGET = 'enc.encoder.layer.1.output.dense.weight'
OVERLAY_MAX_BYTES = 1024 * 1024


def verify_overlay(path, expected_hash, parent):
    # The checksum is supplied by the trusted local operator, not the file.
    with path.open('rb') as source:
        data = source.read(OVERLAY_MAX_BYTES + 1)
    if len(data) > OVERLAY_MAX_BYTES:
        raise ValueError('Overlay is larger than the supported checkpoint size')
    if hashlib.sha256(data).hexdigest() != expected_hash.lower():
        raise ValueError('Overlay digest mismatch')
    candidate = load(data)
    if set(candidate) != set(parent) or TARGET not in candidate:
        raise ValueError('Overlay schema does not match the parent')
    for name, reference in parent.items():
        value = candidate[name]
        if value.shape != reference.shape or value.dtype != reference.dtype:
            raise ValueError('Overlay shape or dtype mismatch')
        if name != TARGET and not torch.equal(value, reference):
            raise ValueError('Only the final internal projection may change')
    target = candidate[TARGET]
    if not torch.isfinite(target).all():
        raise ValueError('Non-finite weight')
    ratio = (target - parent[TARGET]).norm().item() / max(parent[TARGET].norm().item(), 1e-12)
    if not 0 < ratio <= .251:
        raise ValueError('Overlay magnitude outside the tested range')
    return target, ratio


@contextlib.contextmanager
def apply_overlay(parameter, original, target):
    # Use only on an exclusively owned model without concurrent forwards.
    with torch.no_grad():
        base = original.to(parameter.device)
        if not torch.equal(parameter, base):
            raise ValueError('Live target does not match the verified parent')
        try:
            parameter.copy_(target.to(parameter.device))
            yield
        finally:
            parameter.copy_(base)
