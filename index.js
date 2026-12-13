import e from "express";
import xxhash from "xxhash-wasm";
import { createClient } from "redis";

const app = e();
const { h64 } = await xxhash();
const redis = createClient({
    url: "redis://localhost:6379"
});


await redis.connect();

app.get('/check', async (req, res) => {
    const name = req.query.name;
    if (!name) {
        return res.status(400).send("Name query parameter is required");
    }

    const result = await nameExists(name);
    console.log("Result", result)
    return res.json({
        name: name,
        exists: result
    });
});

app.post('/save', async (req, res) => {
    const name = req.query.name;
    if (!name) {
        return res.status(400).send("Name query parameter is required");
    }

    const result = await saveUser(name);

    res.json(result);
})

const BUCKET_COUNT = 2 ** 28;
const HASH_COUNT = 9;
const BLOOM_KEY = "usernames:bloom";
await redis.set(BLOOM_KEY, Buffer.alloc(BUCKET_COUNT / 8), {
    NX: true
});


function getHashIndexes(name) {

    let indexes = [];

    for (let i = 1; i < HASH_COUNT + 1; i++) {
        const hashIndex = h64(name, BigInt(i)) % BigInt(BUCKET_COUNT);
        indexes.push(Number(hashIndex));
    }

    return indexes;
}


async function nameExists(name) {

    const indexes = getHashIndexes(name);
    console.log(indexes);

    const bits = await Promise.all(indexes.map((index) => redis.getBit(BLOOM_KEY, index)));

    return bits.every((bit) => bit === 1);
}

async function saveUser(name) {

    const exists = await nameExists(name);

    if (exists) {
        return {
            status: "failed",
            message: "name already exists"
        }
    } else {
        const indexes = getHashIndexes(name);
        Promise.all(indexes.map((index) => redis.setBit(BLOOM_KEY, index, 1)))
        return {
            status: "success",
            message: "username successfully registered"
        }
    }
}
app.listen(3000, () => {
    console.log("Server is running on port 3000");
});