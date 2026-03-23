// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.13;

import {console} from "forge-std/Test.sol";
import {BlorptLib} from "./BlorptLib.sol";

interface Foo {
    function read() external returns (uint256);
}

contract GeneralTest is BlorptLib {
    function test_return() public {
        address target = deploy("./examples/return.blorpt");
        (bool success, bytes memory data) = target.call(new bytes(0));
        assertEq(success, true);
        console.logBytes(data);
        uint256 value = abi.decode(data, (uint256));
        assertEq(value, 42);
    }

    function test_store_and_return() public {
        address target = deploy("./examples/store-and-return.blorpt");
        (bool success, bytes memory data) = target.call(new bytes(0));
        assertEq(success, true);
        console.logBytes(data);
        uint256 value = abi.decode(data, (uint256));
        assertEq(value, 42);
        bytes32 storedValue = vm.load(target, bytes32(uint256(0)));
        assertEq(uint256(storedValue), 42);
    }

    function test_internal_function() public {
        address target = deploy("./examples/internal-function.blorpt");
        (bool success, bytes memory data) = target.call(new bytes(0));
        assertEq(success, true);
        console.logBytes(data);
        uint256 value = abi.decode(data, (uint256));
        assertEq(value, 42);
        bytes32 storedValue = vm.load(target, bytes32(uint256(0)));
        assertEq(uint256(storedValue), 42);
    }

    function test_entry_function() public {
        address target = deploy("./examples/entry-function.blorpt");
        uint256 value = Foo(target).read();
        assertEq(value, 42);
    }
}
