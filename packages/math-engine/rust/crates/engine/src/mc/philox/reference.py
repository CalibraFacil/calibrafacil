"""Philox4x32-10 in Python integers, written from the published algorithm
(Salmon, Moraes, Dror and Shaw, SC'11), as a separate implementation for the
draws pinned in tests.rs: it first reproduces the known-answer vectors of the
Random123 library (kat_vectors, https://github.com/DEShawResearch/random123,
tests/kat_vectors, lines `philox4x32 7` and `philox4x32 10`; run it with that
file in the current directory), then prints the module's draws for the
(seed, trial, input, draw) of the table.
"""
M0=0xD2511F53; M1=0xCD9E8D57; W0=0x9E3779B9; W1=0xBB67AE85
MASK=0xFFFFFFFF
def philox4x32(rounds, ctr, key):
    c=list(ctr); k=list(key)
    for r in range(rounds):
        if r>0:
            k=[(k[0]+W0)&MASK,(k[1]+W1)&MASK]
        p0=M0*c[0]; p1=M1*c[2]
        hi0,lo0=p0>>32,p0&MASK; hi1,lo1=p1>>32,p1&MASK
        c=[hi1^c[1]^k[0], lo1, hi0^c[3]^k[1], lo0]
    return c
def draw_bits(seed,trial,j,d):
    key=[seed&MASK,(seed>>32)&MASK]
    block=d>>1
    w=philox4x32(10,[trial&MASK,(trial>>32)&MASK,j,block],key)
    if d&1==0: return (w[1]<<32)|w[0]
    return (w[3]<<32)|w[2]
def uniform(bits):
    return ((bits>>12)+0.5)*2.0**-52
if __name__=="__main__":
    # KAT check
    import re
    for line in open("kat_vectors"):
        if line.startswith('philox4x32'):
            f=line.split(); rounds=int(f[1]); ctr=[int(x,16) for x in f[2:6]]; key=[int(x,16) for x in f[6:8]]; exp=[int(x,16) for x in f[8:12]]
            assert philox4x32(rounds,ctr,key)==exp,(line)
    print("python KATs ok")
    cases=[(0,0,0,0),(0,0,0,1),(1,2,3,4),(0x123456789abcdef0,0x0fedcba987654321,7,5),(0xffffffffffffffff,0xffffffffffffffff,255,3),(42,100000,2,1)]
    for s,t,j,d in cases:
        b=draw_bits(s,t,j,d); print(f"({s:#x}, {t:#x}, {j}, {d}, {b:#018x}, {uniform(b)!r}),")
